import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import type { z } from 'zod';
import type { AiProvider } from '@heron/ai';
import { Accounts } from './accounts.ts';
import { AiDrafts } from './ai.ts';
import { Auth, type AuthOptions } from './auth.ts';
import { openDatabase, Refusal } from './database.ts';
import { Drafts } from './drafts.ts';
import { FeedbackBox } from './feedback.ts';
import { Models } from './models.ts';
import { Sources } from './sources.ts';
import {
  accountChangeSchema,
  brandSchema,
  aiSettingsSchema,
  draftRequestSchema,
  draftId,
  draftSchema,
  feedbackChangeSchema,
  feedbackReplySchema,
  modelChangeSchema,
  modelChoiceSchema,
  modelSaveSchema,
  newFeedbackSchema,
  newLinkSchema,
  sourceChangeSchema,
  type Me,
  type ServerProblem,
  type User,
} from './types.ts';

// Scripts only from this site. Inline styles are needed by KaTeX and by previews of documents.
const SITE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');
/**
 * The preview runs the SQL block, which compiles the WebAssembly of SQLite, and the code block, whose
 * program is a worker made from its own text.
 */
const PREVIEW_POLICY = SITE_POLICY.replace(
  "script-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
).replace("form-action 'none'", "form-action 'none'; worker-src blob:");
/** An exported file is one page with its own, stricter policy inside. */
const LESSON_POLICY = "frame-ancestors 'self'";
/** A file of a source can come from anyone, and it must not run as a page of this site. */
const FILE_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'";

const STATUS: Record<
  ServerProblem,
  400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 500 | 502 | 503
> = {
  limit: 429,
  busy: 409,
  quota: 503,
  refused: 422,
  long: 502,
  unavailable: 503,
  type: 415,
  content: 415,
  size: 413,
  empty: 400,
  invalid: 400,
  missing: 404,
  forbidden: 403,
  conflict: 409,
  login: 401,
  failed: 500,
};

/** What a person needs before they have signed in. None of it is about anyone. */
const isPublic = (path: string) =>
  path === '/login.html' || path === '/icon.svg' || path.startsWith('/assets/');

type Env = { Variables: { user: User } };
export type Options = {
  data: string;
  site: string;
  /** Null if there is no sign-in: then there is one person, who owns everything. */
  auth: AuthOptions | null;
  /** Without a provider only copying the prompt into another AI works. */
  ai?: { provider: AiProvider | null; dailyLimit: number; model?: string | undefined } | undefined;
};

/** The site with accounts, drafts, the source library, the brand of the school and feedback. */
export function createApp({ data, site, auth: authOptions, ai }: Options) {
  const db = openDatabase(data);
  const accounts = new Accounts(db);
  const sources = new Sources(db, data);
  const drafts = new Drafts(db);
  const feedback = new FeedbackBox(db);
  const models = new Models(db);
  const drafter = new AiDrafts(db, ai?.provider ?? null, {
    dailyLimit: ai?.dailyLimit ?? 0,
    ...(ai?.model && { model: ai.model }),
  });
  const auth = authOptions && new Auth(authOptions, accounts);
  const local = auth
    ? null
    : accounts.enter({ subject: 'local', name: '', email: '', admin: true });

  const app = new Hono<Env>();
  const problem = (name: ServerProblem) =>
    Response.json({ problem: name }, { status: STATUS[name] });

  app.use(async (c, next) => {
    await next();
    const { headers } = c.res;
    const set = (name: string, value: string) => {
      if (!headers.has(name)) headers.set(name, value);
    };
    const lesson = c.req.path.startsWith('/lessons/');
    const preview = c.req.path.startsWith('/preview-');
    set('Content-Security-Policy', lesson ? LESSON_POLICY : preview ? PREVIEW_POLICY : SITE_POLICY);
    // Names in this folder contain a hash of the content.
    const fixed = c.req.path.startsWith('/assets/') && c.res.ok;
    set('Cache-Control', fixed ? 'public, max-age=31536000, immutable' : 'no-cache');
    set('X-Content-Type-Options', 'nosniff');
    set('Referrer-Policy', 'no-referrer');
    set('X-Robots-Tag', 'noindex');
  });

  app.use('/api/*', async (c, next) => {
    // The sign-in cookie is sent with requests of other sites too, so those must not change data.
    const from = c.req.header('Sec-Fetch-Site');
    const reads = c.req.method === 'GET' || c.req.method === 'HEAD';
    if (!reads && from !== undefined && from !== 'same-origin') return problem('forbidden');
    c.header('Cache-Control', 'no-store');
    return next();
  });

  if (auth) app.route('/', auth.routes());

  app.use(async (c, next) => {
    const user = auth ? auth.user(c) : local;
    if (user) c.set('user', user);
    else if (!isPublic(c.req.path)) {
      if (!auth || c.req.path.startsWith('/api/')) return problem('login');
      return c.redirect(auth.loginPage(c.req.path + new URL(c.req.url).search));
    }
    return next();
  });

  const limit = (megabytes: number) =>
    bodyLimit({ maxSize: megabytes * 1024 * 1024, onError: () => problem('size') });
  const json = limit(1);
  /** The body of the request, if it has the right form. */
  const read = async <T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T>> => {
    const result = schema.safeParse(await c.req.json().catch(() => undefined));
    if (!result.success) throw new Refusal('invalid');
    return result.data;
  };
  const done = (c: Context, found: boolean) => (found ? c.body(null, 204) : problem('missing'));
  const onlyAdmin = (c: Context<Env>) => {
    if (!c.var.user.admin) throw new Refusal('forbidden');
    return c.var.user;
  };

  app.get('/api/me', (c) => {
    const me: Me = {
      ...c.var.user,
      signIn: auth !== null,
      unread: feedback.unread(c.var.user),
    };
    return c.json(me);
  });

  app.post('/api/logout', (c) => {
    auth?.logout(c);
    return c.body(null, 204);
  });

  app.get('/api/users', (c) => {
    onlyAdmin(c);
    return c.json(accounts.list());
  });

  app.patch('/api/users/:id', json, async (c) => {
    const id = c.req.param('id');
    // Otherwise the last administrator could lock the door from the outside.
    if (onlyAdmin(c).id === id) return problem('forbidden');
    const { blocked } = await read(c, accountChangeSchema);
    return done(c, accounts.setBlocked(id, blocked));
  });

  app.delete('/api/users/:id', async (c) => {
    const id = c.req.param('id');
    const admin = onlyAdmin(c);
    if (admin.id === id) return problem('forbidden');
    const files = accounts.remove(id, admin.id);
    await sources.removeFiles(files ?? []);
    return done(c, files !== null);
  });

  app.get('/api/drafts', compress(), (c) => c.json(drafts.list(c.var.user.id)));

  app.get('/api/drafts/:id', compress(), (c) => {
    const draft = drafts.get(c.var.user.id, c.req.param('id'));
    return draft ? c.json(draft) : problem('missing');
  });

  app.put('/api/drafts/:id', limit(10), async (c) => {
    const id = c.req.param('id');
    if (!draftId.safeParse(id).success) return problem('invalid');
    const { owner, version, lesson } = await read(c, draftSchema);
    if (owner !== c.var.user.id) return problem('login');
    return c.json(drafts.save(c.var.user.id, id, version, lesson));
  });

  app.delete('/api/drafts/:id', (c) => done(c, drafts.remove(c.var.user.id, c.req.param('id'))));

  app.get('/api/brand', compress(), (c) => {
    const row = db.prepare("SELECT value FROM settings WHERE name = 'brand'").get();
    return c.json(row ? (JSON.parse(row['value'] as string) as unknown) : null);
  });

  app.put('/api/brand', limit(5), async (c) => {
    onlyAdmin(c);
    const brand = await read(c, brandSchema);
    db.prepare("INSERT OR REPLACE INTO settings (name, value) VALUES ('brand', ?)").run(
      JSON.stringify(brand),
    );
    return c.body(null, 204);
  });

  app.get('/api/feedback', compress(), (c) => c.json(feedback.list(c.var.user)));

  app.post('/api/feedback', json, async (c) => {
    const browser = (c.req.header('User-Agent') ?? '').slice(0, 300);
    const id = feedback.add(c.var.user, await read(c, newFeedbackSchema), browser);
    return c.json({ id }, 201);
  });

  app.post('/api/feedback/:id/messages', json, async (c) => {
    const { text } = await read(c, feedbackReplySchema);
    return done(c, feedback.reply(c.req.param('id'), c.var.user, text));
  });

  app.post('/api/feedback/:id/read', (c) =>
    done(c, feedback.markRead(c.req.param('id'), c.var.user)),
  );

  app.patch('/api/feedback/:id', json, async (c) => {
    const admin = onlyAdmin(c);
    const { status } = await read(c, feedbackChangeSchema);
    return done(c, feedback.setStatus(c.req.param('id'), status, admin));
  });

  app.delete('/api/feedback/:id', (c) => done(c, feedback.remove(c.req.param('id'), c.var.user)));

  app.get('/api/sources', compress(), (c) => c.json(sources.list(c.var.user.id)));

  app.post('/api/sources', async (c) => {
    const body = c.req.raw.body;
    const name = (c.req.query('name') ?? '').replace(/^.*[\\/]/, '').slice(0, 250);
    if (!body) return problem('empty');
    const { source, added } = await sources.addFile(
      c.var.user.id,
      name,
      body as unknown as AsyncIterable<Uint8Array>,
    );
    return c.json(source, added ? 201 : 200);
  });

  app.post('/api/links', json, async (c) => {
    const { url, title } = await read(c, newLinkSchema);
    return c.json(sources.addLink(c.var.user.id, url, title), 201);
  });

  app.patch('/api/sources/:id', json, async (c) => {
    const change = await read(c, sourceChangeSchema);
    const source = sources.update(c.var.user.id, c.req.param('id'), change);
    return source ? c.json(source) : problem('missing');
  });

  app.delete('/api/sources/:id', async (c) =>
    done(c, await sources.remove(c.var.user.id, c.req.param('id'))),
  );

  app.get('/api/sources/:id/file', (c) => {
    const source = sources.get(c.var.user.id, c.req.param('id'));
    if (!source?.file) return problem('missing');
    const { name, mediaType, size } = source.file;
    // The content of a source never changes, so its id is enough.
    const tag = `"${source.id}"`;
    c.header('Cache-Control', 'private, no-cache');
    c.header('ETag', tag);
    if (c.req.header('If-None-Match') === tag) return c.body(null, 304);
    const shown =
      c.req.query('download') === undefined && (source.kind === 'pdf' || source.kind === 'image');
    c.header('Content-Type', mediaType);
    c.header('Content-Length', String(size));
    c.header(
      'Content-Disposition',
      `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (s) => `%${s.charCodeAt(0).toString(16)}`)}`,
    );
    // The PDF viewer of a browser does not work under a policy; it runs apart from the site anyway.
    c.header(
      'Content-Security-Policy',
      source.kind === 'pdf' ? "frame-ancestors 'self'" : FILE_POLICY,
    );
    return c.body(Readable.toWeb(createReadStream(sources.filePath(source.id))) as ReadableStream);
  });

  app.get('/api/models', compress(), (c) => c.json(models.library(c.var.user.id)));

  app.post('/api/models', json, async (c) => {
    const { file, shared } = await read(c, modelSaveSchema);
    return c.json(models.add(c.var.user.id, file, shared), 201);
  });

  app.put('/api/models/:id', json, async (c) => {
    const { file, shared } = await read(c, modelSaveSchema);
    return c.json(models.replace(c.var.user.id, c.req.param('id'), file, shared));
  });

  app.patch('/api/models/:id', json, async (c) => {
    const { shared } = await read(c, modelChangeSchema);
    return c.json(models.share(c.var.user.id, c.req.param('id'), shared));
  });

  app.delete('/api/models/:id', (c) => done(c, models.remove(c.var.user.id, c.req.param('id'))));

  app.put('/api/model-choice', json, async (c) => {
    models.saveChoice(c.var.user.id, await read(c, modelChoiceSchema));
    return c.body(null, 204);
  });

  app.get('/api/ai', (c) => c.json(drafter.status(c.var.user.id)));

  app.get('/api/ai/settings', (c) => {
    onlyAdmin(c);
    return c.json(drafter.view());
  });

  app.put('/api/ai/settings', json, async (c) => {
    onlyAdmin(c);
    drafter.saveSettings(await read(c, aiSettingsSchema));
    return c.body(null, 204);
  });

  // A draft is made in the background: the page asks for it until it is ready.
  app.post('/api/ai/lesson', json, async (c) => {
    const request = await read(c, draftRequestSchema);
    const { user } = c.var;
    return c.json({ id: drafter.start(user, models.choice(user.id), request) }, 202);
  });

  app.get('/api/ai/lesson/:id', (c) => {
    const state = drafter.job(c.var.user.id, c.req.param('id'));
    // A failed draft is still an answer of this request: a proxy may replace the page of an error.
    return c.json(state, 'working' in state ? 202 : 200);
  });

  app.delete('/api/ai/lesson/:id', (c) =>
    done(c, drafter.cancel(c.var.user.id, c.req.param('id'))),
  );

  app.all('/api/*', () => problem('missing'));

  app.use(compress());
  app.get('*', serveStatic({ root: site }));
  app.notFound((c) => c.text('404', 404));
  app.onError((error) => {
    if (error instanceof Refusal) return problem(error.problem);
    console.error(error);
    return problem('failed');
  });
  return Object.assign(app, { close: () => db.close() });
}
