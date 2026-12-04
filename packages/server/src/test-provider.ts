// A small OpenID Connect provider for tests: it signs in `person` without asking anything.
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AuthOptions } from './auth.ts';

export type Person = { sub: string; name: string; email: string; groups: string[] };

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export async function startProvider(first: Person) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const codes = new Map<string, { person: Person; nonce: string; challenge: string }>();
  const tokens = new Map<string, Person>();
  const provider = { person: first as Person | null };

  const server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? '/', issuer);
      const json = (value: unknown, status = 200) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      if (url.pathname === '/.well-known/openid-configuration') {
        json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          userinfo_endpoint: `${issuer}/userinfo`,
          jwks_uri: `${issuer}/jwks`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['S256'],
        });
      } else if (url.pathname === '/jwks') {
        json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'a', alg: 'RS256' }] });
      } else if (url.pathname === '/authorize') {
        const back = new URL(url.searchParams.get('redirect_uri') ?? '');
        back.searchParams.set('state', url.searchParams.get('state') ?? '');
        if (provider.person) {
          const code = randomUUID();
          codes.set(code, {
            person: provider.person,
            nonce: url.searchParams.get('nonce') ?? '',
            challenge: url.searchParams.get('code_challenge') ?? '',
          });
          back.searchParams.set('code', code);
        } else back.searchParams.set('error', 'access_denied');
        response.writeHead(302, { Location: back.href }).end();
      } else if (url.pathname === '/token') {
        let body = '';
        for await (const part of request) body += String(part);
        const form = new URLSearchParams(body);
        const code = codes.get(form.get('code') ?? '');
        codes.delete(form.get('code') ?? '');
        const verifier = createHash('sha256').update(form.get('code_verifier') ?? '');
        if (
          !code ||
          verifier.digest('base64url') !== code.challenge ||
          form.get('client_secret') !== 'secret'
        ) {
          json({ error: 'invalid_grant' }, 400);
          return;
        }
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: issuer,
          aud: form.get('client_id'),
          sub: code.person.sub,
          nonce: code.nonce,
          iat: now,
          exp: now + 60,
        };
        const content = `${encode({ alg: 'RS256', kid: 'a' })}.${encode(claims)}`;
        const signature = sign('sha256', Buffer.from(content), privateKey).toString('base64url');
        const token = randomUUID();
        tokens.set(token, code.person);
        json({
          access_token: token,
          token_type: 'Bearer',
          expires_in: 60,
          id_token: `${content}.${signature}`,
        });
      } else if (url.pathname === '/userinfo') {
        const person = tokens.get((request.headers.authorization ?? '').replace('Bearer ', ''));
        json(person ?? { error: 'invalid_token' }, person ? 200 : 401);
      } else json({}, 404);
    })();
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return Object.assign(provider, {
    issuer,
    options: (url: string): AuthOptions => ({
      url,
      issuer,
      clientId: 'heron',
      clientSecret: 'secret',
      group: 'heron',
      adminGroup: 'me',
    }),
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  });
}
