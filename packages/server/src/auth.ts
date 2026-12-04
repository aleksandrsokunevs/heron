import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import * as oidc from 'openid-client';
import type { Accounts } from './accounts.ts';
import type { LoginProblem } from './types.ts';

export type AuthOptions = {
  /** Address of this site as people see it, for example https://heron.example. */
  url: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** Who may use the site, and who looks after it. An administrator needs no other group. */
  group: string;
  adminGroup: string;
};

/** Null means that everything belongs to the person at this computer. */
export function readAuth(env: NodeJS.ProcessEnv, hostname: string): AuthOptions | null {
  const names = {
    url: 'HERON_URL',
    issuer: 'HERON_OIDC_ISSUER',
    clientId: 'HERON_OIDC_CLIENT_ID',
    clientSecret: 'HERON_OIDC_CLIENT_SECRET',
  } as const;
  const missing = Object.values(names).filter((name) => !env[name]);
  if (missing.length === Object.keys(names).length) {
    // A forgotten setting must not open the data of everyone to the internet.
    const local = /^(127\.|::1$|localhost$)/.test(hostname);
    if (local || env['HERON_WITHOUT_LOGIN'] === 'yes') return null;
    throw new Error(
      `Sign-in is not set up: ${missing.join(', ')}. ` +
        'To run without it, set HERON_WITHOUT_LOGIN=yes; then everyone who reaches the site is an administrator.',
    );
  }
  if (missing.length > 0) throw new Error(`Missing settings: ${missing.join(', ')}`);
  return {
    url: env[names.url] ?? '',
    issuer: env[names.issuer] ?? '',
    clientId: env[names.clientId] ?? '',
    clientSecret: env[names.clientSecret] ?? '',
    group: env['HERON_GROUP'] || 'heron',
    adminGroup: env['HERON_ADMIN_GROUP'] || 'heron-admin',
  };
}

const LOGIN_MINUTES = 10;

/** Only an address of this site, so that a link cannot lead from the sign-in to another one. */
export function localPath(value: string | undefined, origin: string): string {
  if (!value?.startsWith('/') || !URL.canParse(value, origin)) return '/';
  const address = new URL(value, origin);
  return address.origin === origin ? address.pathname + address.search + address.hash : '/';
}

type Attempt = { state: string; nonce: string; verifier: string; to: string };

/** Sign-in with an OpenID Connect provider such as Pocket ID; sessions are our own. */
export class Auth {
  private readonly options: AuthOptions;
  private readonly accounts: Accounts;
  private readonly origin: string;
  private readonly secure: boolean;
  private configuration: Promise<oidc.Configuration> | null = null;

  constructor(options: AuthOptions, accounts: Accounts) {
    this.options = options;
    this.accounts = accounts;
    this.origin = new URL(options.url).origin;
    this.secure = this.origin.startsWith('https:');
  }

  /** Asked when it is needed first, so that the site starts even if the provider is down. */
  private configure(): Promise<oidc.Configuration> {
    const { issuer, clientId, clientSecret } = this.options;
    const address = new URL(issuer);
    const local = ['127.0.0.1', 'localhost'].includes(address.hostname);
    this.configuration ??= oidc
      .discovery(address, clientId, clientSecret, undefined, {
        timeout: 10,
        execute: local ? [oidc.allowInsecureRequests] : [],
      })
      .catch((error: unknown) => {
        this.configuration = null;
        throw error;
      });
    return this.configuration;
  }

  private cookie(name: string) {
    // A cookie with this prefix cannot be set by another site of the same domain.
    return { name, prefix: this.secure ? ('host' as const) : undefined };
  }

  private setCookie(c: Context, cookie: string, value: string, maxAge: number): void {
    const { name, prefix } = this.cookie(cookie);
    const common = { path: '/', httpOnly: true, sameSite: 'Lax', maxAge } as const;
    setCookie(c, name, value, prefix ? { ...common, secure: true, prefix } : common);
  }

  private getCookie(c: Context, cookie: string): string {
    const { name, prefix } = this.cookie(cookie);
    return (prefix ? getCookie(c, name, prefix) : getCookie(c, name)) ?? '';
  }

  private deleteCookie(c: Context, cookie: string): void {
    const { name, prefix } = this.cookie(cookie);
    deleteCookie(c, name, { path: '/', ...(prefix && { secure: true, prefix }) });
  }

  user(c: Context) {
    const token = this.getCookie(c, 'heron');
    return token ? this.accounts.bySession(token) : null;
  }

  logout(c: Context): void {
    this.accounts.endSession(this.getCookie(c, 'heron'));
    this.deleteCookie(c, 'heron');
  }

  loginPage(to: string): string {
    return `/login.html?to=${encodeURIComponent(to)}`;
  }

  routes(): Hono {
    const app = new Hono();
    const redirectUri = `${this.origin}/auth/callback`;

    app.get('/auth/start', async (c) => {
      const to = localPath(c.req.query('to'), this.origin);
      try {
        const configuration = await this.configure();
        const attempt: Attempt = {
          state: oidc.randomState(),
          nonce: oidc.randomNonce(),
          verifier: oidc.randomPKCECodeVerifier(),
          to,
        };
        this.setCookie(c, 'heron-login', JSON.stringify(attempt), LOGIN_MINUTES * 60);
        const address = oidc.buildAuthorizationUrl(configuration, {
          redirect_uri: redirectUri,
          scope: 'openid profile email groups',
          state: attempt.state,
          nonce: attempt.nonce,
          code_challenge: await oidc.calculatePKCECodeChallenge(attempt.verifier),
          code_challenge_method: 'S256',
        });
        return c.redirect(address.href);
      } catch (error) {
        console.error('Sign-in could not start:', error);
        return this.refuse(c, 'failed', to);
      }
    });

    app.get('/auth/callback', async (c) => {
      let to = '/';
      try {
        const attempt = JSON.parse(this.getCookie(c, 'heron-login') || 'null') as Attempt | null;
        this.deleteCookie(c, 'heron-login');
        if (!attempt) return this.refuse(c, 'expired', to);
        to = localPath(attempt.to, this.origin);
        // The person pressed "cancel", or is not in a group that this client allows.
        if (c.req.query('error') === 'access_denied') return this.refuse(c, 'group', to);

        const configuration = await this.configure();
        const address = new URL(redirectUri);
        address.search = new URL(c.req.url).search;
        const tokens = await oidc.authorizationCodeGrant(configuration, address, {
          pkceCodeVerifier: attempt.verifier,
          expectedState: attempt.state,
          expectedNonce: attempt.nonce,
          idTokenExpected: true,
        });
        const subject = tokens.claims()?.sub ?? '';
        const person = await oidc.fetchUserInfo(configuration, tokens.access_token, subject);
        const groups = Array.isArray(person['groups']) ? (person['groups'] as unknown[]) : [];
        const admin = groups.includes(this.options.adminGroup);
        if (!admin && !groups.includes(this.options.group)) return this.refuse(c, 'group', to);

        const user = this.accounts.enter({
          subject,
          name: person.name || person.preferred_username || person.email || subject,
          email: person.email ?? '',
          admin,
        });
        if (!user) return this.refuse(c, 'blocked', to);
        const { token, seconds } = this.accounts.startSession(user);
        this.setCookie(c, 'heron', token, seconds);
        return c.redirect(to);
      } catch (error) {
        console.error('Sign-in failed:', error);
        return this.refuse(c, 'failed', to);
      }
    });
    return app;
  }

  private refuse(c: Context, problem: LoginProblem, to: string) {
    return c.redirect(`${this.loginPage(to)}&problem=${problem}`);
  }
}
