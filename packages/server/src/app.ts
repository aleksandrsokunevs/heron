import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import { SourceError, SourceStore } from './store.ts';
import { newLinkSchema, sourceChangeSchema, type ServerProblem } from './types.ts';

export { SourceStore };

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
/** An exported file is one page with its own, stricter policy inside. */
const LESSON_POLICY = "frame-ancestors 'self'";
/** A file of a source can come from anyone, and it must not run as a page of this site. */
const FILE_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'";

const STATUS: Record<ServerProblem, 400 | 403 | 404 | 413 | 415 | 500> = {
  type: 415,
  content: 415,
  size: 413,
  empty: 400,
  invalid: 400,
  missing: 404,
  forbidden: 403,
  failed: 500,
};

/** The site and the source library. There is no sign-in here: the proxy in front must have one. */
export function createApp({ store, site }: { store: SourceStore; site: string }): Hono {
  const app = new Hono();
  const problem = (name: ServerProblem) =>
    Response.json({ problem: name }, { status: STATUS[name] });

  app.use(async (c, next) => {
    await next();
    const { headers } = c.res;
    const set = (name: string, value: string) => {
      if (!headers.has(name)) headers.set(name, value);
    };
    const lesson = c.req.path.startsWith('/lessons/');
    set('Content-Security-Policy', lesson ? LESSON_POLICY : SITE_POLICY);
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

  app.get('/api/sources', compress(), (c) => c.json(store.list()));

  app.post('/api/sources', async (c) => {
    const body = c.req.raw.body;
    const name = (c.req.query('name') ?? '').replace(/^.*[\\/]/, '').slice(0, 250);
    if (!body) return problem('empty');
    const { source, added } = await store.addFile(
      name,
      body as unknown as AsyncIterable<Uint8Array>,
    );
    return c.json(source, added ? 201 : 200);
  });

  const json = bodyLimit({ maxSize: 1024 * 1024, onError: () => problem('size') });
  const readJson = async (request: Request): Promise<unknown> => {
    try {
      return await request.json();
    } catch {
      return null;
    }
  };

  app.post('/api/links', json, async (c) => {
    const link = newLinkSchema.safeParse(await readJson(c.req.raw));
    if (!link.success) return problem('invalid');
    return c.json(store.addLink(link.data.url, link.data.title), 201);
  });

  app.patch('/api/sources/:id', json, async (c) => {
    const change = sourceChangeSchema.safeParse(await readJson(c.req.raw));
    if (!change.success) return problem('invalid');
    const source = store.update(c.req.param('id'), change.data);
    return source ? c.json(source) : problem('missing');
  });

  app.delete('/api/sources/:id', async (c) =>
    (await store.remove(c.req.param('id'))) ? c.body(null, 204) : problem('missing'),
  );

  app.get('/api/sources/:id/file', (c) => {
    const source = store.get(c.req.param('id'));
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
    return c.body(Readable.toWeb(createReadStream(store.filePath(source.id))) as ReadableStream);
  });

  app.all('/api/*', () => problem('missing'));

  app.use(compress());
  app.get('*', serveStatic({ root: site }));
  app.notFound((c) => c.text('404', 404));
  app.onError((error) => {
    if (error instanceof SourceError) return problem(error.problem);
    console.error(error);
    return problem('failed');
  });
  return app;
}
