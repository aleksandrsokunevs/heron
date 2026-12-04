import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { Sources } from './sources.ts';
import { MAX_FILE_SIZE, type Source } from './types.ts';

const PNG = Buffer.from('\x89PNG\r\n\x1a\n pixels', 'latin1');

let folder: string;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'heron-'));
  writeFileSync(join(folder, 'index.html'), '<p>site</p>');
  app = createApp({ data: join(folder, 'data'), site: folder, auth: null });
});
afterEach(() => {
  app.close();
  rmSync(folder, { recursive: true });
});

const upload = (name: string, body: BodyInit = PNG) =>
  app.request(`/api/sources?name=${encodeURIComponent(name)}`, { method: 'POST', body });
const add = async (name: string, body?: BodyInit) =>
  (await (await upload(name, body)).json()) as Source;
const patch = (id: string, change: unknown) =>
  app.request(`/api/sources/${id}`, { method: 'PATCH', body: JSON.stringify(change) });
const list = async () => (await (await app.request('/api/sources')).json()) as Source[];
const files = () => readdirSync(join(folder, 'data/files'));

describe('files', () => {
  it('keeps a file with its name and gives it back', async () => {
    const response = await upload('C:\\Mapes\\Vārsts_5-2.PNG');
    expect(response.status).toBe(201);
    const source = (await response.json()) as Source;
    expect(source).toMatchObject({
      kind: 'image',
      title: 'Vārsts 5-2',
      file: { name: 'Vārsts_5-2.PNG', mediaType: 'image/png', size: PNG.length },
      tags: [],
    });
    const file = await app.request(`/api/sources/${source.id}/file`);
    expect(Buffer.from(await file.arrayBuffer())).toEqual(PNG);
    expect(file.headers.get('Content-Type')).toBe('image/png');
    expect(file.headers.get('Content-Disposition')).toContain("UTF-8''V%C4%81rsts_5-2.PNG");
    const again = await app.request(`/api/sources/${source.id}/file`, {
      headers: { 'If-None-Match': file.headers.get('ETag') ?? '' },
    });
    expect(again.status).toBe(304);
  });

  it('keeps the same content once', async () => {
    const first = await add('a.png');
    const second = await upload('b.png');
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(first);
    const together = await Promise.all([add('c.txt', 'x'), add('d.txt', 'x')]);
    expect(together[0]).toEqual(together[1]);
    expect(files()).toHaveLength(2);
  });

  it.each([
    ['virus.exe', PNG, 415, 'type'],
    ['page.html', '<script>', 415, 'type'],
    ['old.doc', PNG, 415, 'type'],
    ['not-really.pdf', PNG, 415, 'content'],
    ['empty.txt', new Uint8Array(0), 400, 'empty'],
  ])('refuses %s and leaves nothing behind', async (name, body, status, problem) => {
    const response = await upload(name, body);
    expect([response.status, await response.json()]).toEqual([status, { problem }]);
    expect([await list(), files(), readdirSync(join(folder, 'data/incoming'))]).toEqual([
      [],
      [],
      [],
    ]);
  });

  it('refuses a file that is too large while it is still arriving', async () => {
    let sent = 0;
    const endless = async function* () {
      for (;;) {
        sent++;
        yield new Uint8Array(16 * 1024 * 1024);
      }
    };
    const db = openDatabase(join(folder, 'other'));
    const sources = new Sources(db, join(folder, 'other'));
    await expect(sources.addFile('x', 'a.txt', endless())).rejects.toThrow('size');
    db.close();
    expect(sent).toBe(Math.floor(MAX_FILE_SIZE / (16 * 1024 * 1024)) + 1);
    expect(files()).toEqual([]);
  });

  it('never lets a file run as a page of the site', async () => {
    const svg = await add('a.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    const image = await app.request(`/api/sources/${svg.id}/file`);
    expect(image.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(image.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const text = await add('a.md', '<script>');
    const file = await app.request(`/api/sources/${text.id}/file`);
    expect(file.headers.get('Content-Disposition')).toMatch(/^attachment/);
  });
});

describe('descriptions', () => {
  it('changes only the given fields and keeps them after a restart', async () => {
    const { id } = await add('a.png');
    const changed = await patch(id, { tags: ['pneimatika', ' vārsti ', 'vārsti'], notes: '**!**' });
    expect(await changed.json()).toMatchObject({ title: 'a', tags: ['pneimatika', 'vārsti'] });
    await patch(id, { author: 'Anna' });
    app.close();
    app = createApp({ data: join(folder, 'data'), site: folder, auth: null });
    expect((await list())[0]).toMatchObject({
      author: 'Anna',
      notes: '**!**',
      tags: ['pneimatika', 'vārsti'],
    });
  });

  it.each([{ title: ' ' }, { id: 'x' }, { tags: 'a' }, { url: 'javascript:alert(1)' }, null])(
    'refuses %j',
    async (change) => {
      const { id } = await add('a.png');
      expect((await patch(id, change)).status).toBe(400);
    },
  );

  it('keeps links, but only of the web', async () => {
    const link = (url: string) =>
      app.request('/api/links', { method: 'POST', body: JSON.stringify({ url }) });
    expect(await (await link('https://www.festo.com/lv/')).json()).toMatchObject({
      kind: 'link',
      title: 'festo.com/lv',
      file: null,
    });
    expect((await link('file:///etc/passwd')).status).toBe(400);
  });
});

it('removes a source with its file', async () => {
  const { id } = await add('a.png');
  const remove = () => app.request(`/api/sources/${id}`, { method: 'DELETE' });
  expect((await remove()).status).toBe(204);
  expect((await remove()).status).toBe(404);
  expect([await list(), files()]).toEqual([[], []]);
});

it('refuses changes that another site asks for', async () => {
  const response = await app.request('/api/sources?name=a.txt', {
    method: 'POST',
    body: 'x',
    headers: { 'Sec-Fetch-Site': 'cross-site' },
  });
  expect(response.status).toBe(403);
});

it('serves the site with its policy, and nothing outside its folder', async () => {
  const page = await app.request('/');
  expect(await page.text()).toBe('<p>site</p>');
  expect(page.headers.get('Content-Security-Policy')).toContain("script-src 'self'");
  for (const path of [
    '/data/../../x',
    '/..%2f..%2fetc/passwd',
    '/api/unknown',
    '/api/sources/..%2f..%2fheron.db/file',
  ]) {
    expect((await app.request(path)).status, path).toBe(404);
  }
});
