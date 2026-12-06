import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { localPath, readAuth } from './auth.ts';
import { MIGRATIONS } from './database.ts';
import { startProvider } from './test-provider.ts';
import { EXAMPLE_MODEL } from '@heron/models/custom/prompt';
import type {
  Account,
  Feedback,
  Me,
  ModelLibrary,
  Source,
  StoredDraft,
  StoredModel,
} from './types.ts';

const URL_OF_SITE = 'https://heron.example';
const ANNA = { sub: 'anna', name: 'Anna', email: 'anna@example.lv', groups: ['heron'] };
const BEN = { sub: 'ben', name: 'Bens', email: 'ben@example.lv', groups: ['heron'] };
const ADMIN = { sub: 'admin', name: 'Vadītāja', email: 'v@example.lv', groups: ['me'] };
const ID = '0123456789abcdef';

let provider: Awaited<ReturnType<typeof startProvider>>;
let folder: string;
let app: ReturnType<typeof createApp>;

const open = () =>
  createApp({
    data: join(folder, 'data'),
    site: folder,
    auth: provider.options(URL_OF_SITE),
  });

beforeAll(async () => {
  provider = await startProvider(ANNA);
});
afterAll(() => provider.stop());
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'heron-'));
  writeFileSync(join(folder, 'index.html'), '<p>site</p>');
  writeFileSync(join(folder, 'login.html'), '<p>sign in</p>');
  app = open();
});
afterEach(() => {
  app.close();
  rmSync(folder, { recursive: true });
});

const location = (response: Response) => response.headers.get('Location') ?? '';
const cookies = (response: Response) =>
  response.headers.getSetCookie().map((cookie) => cookie.split(';')[0] ?? '');

async function attempt(to = '/') {
  const start = await app.request(`/auth/start?to=${encodeURIComponent(to)}`);
  const asked = await fetch(location(start), { redirect: 'manual' });
  return { cookie: cookies(start).join('; '), address: location(asked) };
}

async function callback({ cookie, address }: Awaited<ReturnType<typeof attempt>>) {
  return app.request(address.replace(URL_OF_SITE, ''), { headers: { Cookie: cookie } });
}

/** Requests of a person who has signed in. */
async function signIn(person: typeof ANNA) {
  provider.person = person;
  const answer = await callback(await attempt());
  const cookie = cookies(answer).find((value) => value.startsWith('__Host-heron=')) ?? '';
  expect(cookie).not.toBe('');
  const request = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { Cookie: cookie },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  return {
    request,
    status: async (method: string, path: string, body?: unknown) =>
      (await request(method, path, body)).status,
    get: async <T>(path: string) => (await (await request('GET', path)).json()) as T,
    upload: async (name: string, text: string) =>
      (await (
        await app.request(`/api/sources?name=${name}`, {
          method: 'POST',
          headers: { Cookie: cookie },
          body: text,
        })
      ).json()) as Source,
  };
}

describe('sign-in', () => {
  it('lets nobody see anything before it, except the sign-in page', async () => {
    const page = await app.request('/edit.html?draft=1');
    expect([page.status, location(page)]).toEqual([302, '/login.html?to=%2Fedit.html%3Fdraft%3D1']);
    for (const path of ['/api/me', '/api/sources', '/api/drafts', '/api/brand', '/api/x']) {
      expect((await app.request(path)).status, path).toBe(401);
    }
    for (const path of ['/lessons/a.html', '/templates/a.html', '//api/sources', '/API/sources']) {
      expect((await app.request(path)).status, path).toBe(302);
    }
    // Files for everyone are no way around to the others.
    for (const path of [
      '..%2findex.html',
      '%2e%2e/index.html',
      '..%5cindex.html',
      '../index.html',
    ]) {
      const answer = await app.request(`/assets/${path}`);
      expect([302, 404], path).toContain(answer.status);
    }
    expect(await (await app.request('/login.html')).text()).toBe('<p>sign in</p>');
  });

  it('makes an account and returns to the page that was asked for', async () => {
    provider.person = ANNA;
    const answer = await callback(await attempt('/edit.html?draft=1'));
    expect(location(answer)).toBe('/edit.html?draft=1');
    const cookie = answer.headers.getSetCookie().find((value) => value.includes('__Host-heron='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const anna = await signIn({ ...ANNA, name: 'Anna Ozola' });
    expect(await anna.get<Me>('/api/me')).toMatchObject({
      name: 'Anna Ozola',
      email: 'anna@example.lv',
      admin: false,
      signIn: true,
    });
    const admin = await signIn(ADMIN);
    expect(await admin.get<Account[]>('/api/users')).toHaveLength(2);
  });

  it('refuses people outside the groups and a cancelled sign-in', async () => {
    provider.person = { ...ANNA, groups: ['other'] };
    expect(location(await callback(await attempt()))).toContain('problem=group');
    provider.person = null;
    expect(location(await callback(await attempt()))).toContain('problem=group');
  });

  it('refuses an answer that this browser did not ask for', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    provider.person = ANNA;
    const mine = await attempt();
    const other = await attempt();
    const mixed = await callback({ cookie: mine.cookie, address: other.address });
    expect(location(mixed)).toContain('problem=failed');
    const without = await callback({ cookie: '', address: other.address });
    expect(location(without)).toContain('problem=expired');
    expect([...cookies(mixed), ...cookies(without)].join()).not.toMatch(/__Host-heron=./);
    // A code works once.
    expect(location(await callback(mine))).toBe('/');
    expect(location(await callback(mine))).toContain('problem=failed');
    vi.restoreAllMocks();
  });

  it('ends with signing out and after a week', async () => {
    const anna = await signIn(ANNA);
    expect(await anna.status('POST', '/api/logout')).toBe(204);
    expect(await anna.status('GET', '/api/me')).toBe(401);

    const again = await signIn(ANNA);
    vi.useFakeTimers({ now: Date.now() + 8 * 24 * 60 * 60 * 1000, toFake: ['Date'] });
    expect(await again.status('GET', '/api/me')).toBe(401);
    vi.useRealTimers();
  });

  it('never leads to another site', () => {
    const origin = 'https://heron.example';
    for (const path of ['https://evil.example/', '//evil.example', '/\\evil.example', 'x', '']) {
      expect(localPath(path, origin), path).toBe('/');
    }
    expect(localPath('/library.html#a', origin)).toBe('/library.html#a');
  });

  it('cannot be forgotten on a server that others can reach', () => {
    expect(readAuth({}, '127.0.0.1')).toBeNull();
    expect(() => readAuth({}, '0.0.0.0')).toThrow('HERON_OIDC_ISSUER');
    expect(readAuth({ HERON_WITHOUT_LOGIN: 'yes' }, '0.0.0.0')).toBeNull();
    expect(() => readAuth({ HERON_URL: 'https://a.lv' }, '127.0.0.1')).toThrow('CLIENT_SECRET');
  });
});

describe('what belongs to whom', () => {
  it('keeps sources private until their owner shares them', async () => {
    const anna = await signIn(ANNA);
    const ben = await signIn(BEN);
    const admin = await signIn(ADMIN);
    const { id } = await anna.upload('a.txt', 'x');
    const file = `/api/sources/${id}/file`;
    for (const other of [ben, admin]) {
      expect(await other.get<Source[]>('/api/sources')).toEqual([]);
      expect(await other.status('GET', file)).toBe(404);
      expect(await other.status('PATCH', `/api/sources/${id}`, { shared: true })).toBe(404);
      expect(await other.status('DELETE', `/api/sources/${id}`)).toBe(404);
    }
    // The same file of another person is a source of its own and tells nothing about this one.
    expect((await ben.upload('b.txt', 'x')).id).not.toBe(id);

    expect(await anna.status('PATCH', `/api/sources/${id}`, { shared: true })).toBe(200);
    const shared = (await ben.get<Source[]>('/api/sources')).find((source) => source.id === id);
    expect(shared).toMatchObject({ mine: false, shared: true, owner: 'Anna' });
    expect(await ben.status('GET', file)).toBe(200);
    expect(await ben.status('PATCH', `/api/sources/${id}`, { title: 'b' })).toBe(403);
    expect(await ben.status('DELETE', `/api/sources/${id}`)).toBe(403);
    await anna.status('PATCH', `/api/sources/${id}`, { shared: false });
    expect(await ben.status('GET', file)).toBe(404);
  });

  it('keeps drafts private and never overwrites a newer version', async () => {
    const anna = await signIn(ANNA);
    const ben = await signIn(BEN);
    const path = `/api/drafts/${ID}`;
    const owners = {
      anna: (await anna.get<Me>('/api/me')).id,
      ben: (await ben.get<Me>('/api/me')).id,
    };
    const save = (version: number, title: string, owner = owners.anna) => ({
      owner,
      version,
      lesson: { title, pages: [] },
    });
    expect(await (await anna.request('PUT', path, save(0, 'a'))).json()).toMatchObject({
      version: 1,
    });
    expect(await anna.status('PUT', path, save(1, 'b'))).toBe(200);
    expect(await anna.status('PUT', path, save(1, 'c'))).toBe(409);
    expect((await anna.get<StoredDraft>(path)).lesson).toEqual({ title: 'b', pages: [] });

    expect(await ben.get<StoredDraft[]>('/api/drafts')).toEqual([]);
    expect(await ben.status('GET', path)).toBe(404);
    expect(await ben.status('PUT', path, save(0, 'x', owners.ben))).toBe(409);
    expect(await ben.status('PUT', path, save(2, 'x', owners.ben))).toBe(404);
    // Ben has signed in where Anna was still writing.
    expect(await ben.status('PUT', '/api/drafts/1111111111111111', save(0, 'x'))).toBe(401);
    expect(await ben.status('DELETE', path)).toBe(404);
    expect((await anna.get<StoredDraft>(path)).version).toBe(2);

    expect(await anna.status('PUT', '/api/drafts/..', save(0, 'x'))).not.toBe(200);
    expect(await anna.status('PUT', `/api/drafts/${ID}`, { ...save(2, ''), lesson: [] })).toBe(400);
    expect(await anna.status('DELETE', path)).toBe(204);
    expect(await anna.status('PUT', path, save(2, 'x'))).toBe(404);
  });

  it('has one brand for everyone, which only an administrator changes', async () => {
    const anna = await signIn(ANNA);
    const admin = await signIn(ADMIN);
    const brand = { brandVersion: 1, name: 'Skola', colors: {}, fonts: {} };
    expect(await anna.status('PUT', '/api/brand', brand)).toBe(403);
    expect(await anna.get('/api/brand')).toBeNull();
    expect(await admin.status('PUT', '/api/brand', brand)).toBe(204);
    expect(await anna.get('/api/brand')).toEqual(brand);
    expect(await admin.status('PUT', '/api/brand', { name: 'x' })).toBe(400);
  });

  it('lets only an administrator see and change the AI settings', async () => {
    const anna = await signIn(ANNA);
    const admin = await signIn(ADMIN);
    const settings = { model: 'gemini-cits', thinking: 'low', dailyLimit: 5 };
    expect(await anna.status('GET', '/api/ai/settings')).toBe(403);
    expect(await anna.status('PUT', '/api/ai/settings', settings)).toBe(403);
    expect(await admin.status('PUT', '/api/ai/settings', settings)).toBe(204);
    expect(await admin.get('/api/ai/settings')).toMatchObject({ settings });
    expect(await anna.get('/api/ai')).toMatchObject({ limit: 5 });
    expect(await admin.status('PUT', '/api/ai/settings', { ...settings, model: 'a/b' })).toBe(400);
  });
});

describe('the library of models', () => {
  const file = (title: string) => ({ ...structuredClone(EXAMPLE_MODEL), title });

  it('keeps models private until their owner shares them, and only the owner changes them', async () => {
    const anna = await signIn(ANNA);
    const added = await anna.request('POST', '/api/models', { file: file('Annas RC') });
    expect(added.status).toBe(201);
    const { id } = (await added.json()) as StoredModel;
    // A new model is in the menu of its owner at once.
    expect((await anna.get<ModelLibrary>('/api/models')).choice.picked).toEqual([id]);

    const ben = await signIn(BEN);
    expect((await ben.get<ModelLibrary>('/api/models')).models).toEqual([]);
    expect(await ben.status('PATCH', `/api/models/${id}`, { shared: true })).toBe(404);

    expect(await anna.status('PATCH', `/api/models/${id}`, { shared: true })).toBe(200);
    const seen = (await ben.get<ModelLibrary>('/api/models')).models;
    expect(seen).toMatchObject([{ id, mine: false, owner: 'Anna', shared: true }]);
    expect(seen[0]?.file).toMatchObject({ title: 'Annas RC' });

    expect(await ben.status('PUT', `/api/models/${id}`, { file: file('Bena RC') })).toBe(404);
    expect(await ben.status('DELETE', `/api/models/${id}`)).toBe(404);
    expect(await anna.status('PUT', `/api/models/${id}`, { file: file('Jaunā RC') })).toBe(200);
    expect((await ben.get<ModelLibrary>('/api/models')).models[0]?.file).toMatchObject({
      title: 'Jaunā RC',
    });
    expect(await anna.status('DELETE', `/api/models/${id}`)).toBe(204);
    expect((await ben.get<ModelLibrary>('/api/models')).models).toEqual([]);
  });

  it('takes only files that pass their own tests', async () => {
    const anna = await signIn(ANNA);
    const wrong = file('Kļūda');
    (wrong.tests[0] as { expect: Record<string, number> }).expect = { tau: 9 };
    expect(await anna.status('POST', '/api/models', { file: wrong })).toBe(415);
    expect(await anna.status('POST', '/api/models', { file: { format: 'cits' } })).toBe(400);
  });

  it('remembers for each person which models they want', async () => {
    const anna = await signIn(ANNA);
    const choice = { hidden: ['sequence', 'sequence'], picked: [] };
    expect(await anna.status('PUT', '/api/model-choice', choice)).toBe(204);
    expect((await anna.get<ModelLibrary>('/api/models')).choice).toEqual({
      hidden: ['sequence'],
      picked: [],
    });
    const ben = await signIn(BEN);
    expect((await ben.get<ModelLibrary>('/api/models')).choice).toEqual({ hidden: [], picked: [] });
  });
});

describe('administration', () => {
  it('is closed to others', async () => {
    const anna = await signIn(ANNA);
    expect(await anna.status('GET', '/api/users')).toBe(403);
    expect(await anna.status('PATCH', '/api/users/x', { blocked: true })).toBe(403);
    expect(await anna.status('DELETE', '/api/users/x')).toBe(403);
  });

  it('blocks a person at once, but never the one who does it', async () => {
    const anna = await signIn(ANNA);
    const admin = await signIn(ADMIN);
    const { id } = await anna.get<Me>('/api/me');
    expect(await admin.status('PATCH', `/api/users/${id}`, { blocked: true })).toBe(204);
    expect(await anna.status('GET', '/api/me')).toBe(401);
    provider.person = ANNA;
    expect(location(await callback(await attempt()))).toContain('problem=blocked');
    await admin.status('PATCH', `/api/users/${id}`, { blocked: false });
    await signIn(ANNA);
    const me = await admin.get<Me>('/api/me');
    expect(await admin.status('PATCH', `/api/users/${me.id}`, { blocked: true })).toBe(403);
    expect(await admin.status('DELETE', `/api/users/${me.id}`)).toBe(403);
  });

  it('deletes an account with everything private and keeps what is shared', async () => {
    const anna = await signIn(ANNA);
    const admin = await signIn(ADMIN);
    await admin.upload('same.txt', 'shared');
    const shared = await anna.upload('a.txt', 'shared');
    const secret = await anna.upload('b.txt', 'private');
    await anna.status('PATCH', `/api/sources/${shared.id}`, { shared: true });
    const model = { file: EXAMPLE_MODEL, shared: true };
    const sharedModel = (await (
      await anna.request('POST', '/api/models', model)
    ).json()) as StoredModel;
    await anna.request('POST', '/api/models', { file: EXAMPLE_MODEL });
    const { id } = await anna.get<Me>('/api/me');
    const draft = { owner: id, version: 0, lesson: { pages: [] } };
    expect(await anna.status('PUT', `/api/drafts/${ID}`, draft)).toBe(200);
    await anna.status('POST', '/api/feedback', { kind: 'bug', page: 'edit', text: 'x' });
    expect(await admin.status('DELETE', `/api/users/${id}`)).toBe(204);
    expect(await anna.status('GET', '/api/me')).toBe(401);
    expect(await admin.get<Feedback[]>('/api/feedback')).toEqual([]);
    const left = await admin.get<Source[]>('/api/sources');
    expect(left.find((source) => source.id === shared.id)).toMatchObject({ mine: true });
    expect(left).toHaveLength(2);
    const models = (await admin.get<ModelLibrary>('/api/models')).models;
    expect(models).toMatchObject([{ id: sharedModel.id, mine: true }]);
    expect(readdirSync(join(folder, 'data/files'))).not.toContain(secret.id);
  });
});

it('carries feedback there and back', async () => {
  const anna = await signIn(ANNA);
  const ben = await signIn(BEN);
  const admin = await signIn(ADMIN);
  const unread = async (person: typeof anna) => (await person.get<Me>('/api/me')).unread;
  const first = async (person: typeof anna) => (await person.get<Feedback[]>('/api/feedback'))[0];

  const sent = { kind: 'idea', page: 'library', text: 'Vajag mapes' };
  const { id } = (await (await anna.request('POST', '/api/feedback', sent)).json()) as Feedback;
  expect([await unread(anna), await unread(ben), await unread(admin)]).toEqual([0, 0, 1]);
  expect(await first(admin)).toMatchObject({ author: 'Anna', status: 'new', unread: true });
  expect(await first(ben)).toBeUndefined();
  for (const [method, path, body] of [
    ['POST', 'messages', { text: 'x' }],
    ['POST', 'read', undefined],
  ] as const) {
    expect(await ben.status(method, `/api/feedback/${id}/${path}`, body)).toBe(404);
  }
  expect(await ben.status('DELETE', `/api/feedback/${id}`)).toBe(404);
  expect(await anna.status('PATCH', `/api/feedback/${id}`, { status: 'done' })).toBe(403);

  await admin.status('POST', `/api/feedback/${id}/read`);
  expect(await unread(admin)).toBe(0);
  await admin.status('POST', `/api/feedback/${id}/messages`, { text: 'Laba doma' });
  await admin.status('PATCH', `/api/feedback/${id}`, { status: 'planned' });
  expect([await unread(anna), await unread(admin)]).toEqual([1, 0]);
  expect(await first(anna)).toMatchObject({
    status: 'planned',
    unread: true,
    messages: [
      { author: 'Anna', mine: true, text: 'Vajag mapes' },
      { author: 'Vadītāja', mine: false, text: 'Laba doma' },
    ],
  });
  await anna.status('POST', `/api/feedback/${id}/read`);
  await anna.status('POST', `/api/feedback/${id}/messages`, { text: 'Paldies' });
  expect([await unread(anna), await unread(admin)]).toEqual([0, 1]);
  expect(await anna.status('POST', '/api/feedback', { ...sent, text: ' ' })).toBe(400);
  expect(await anna.status('DELETE', `/api/feedback/${id}`)).toBe(204);
});

it('gives the sources from before accounts to the first administrator', async () => {
  const data = join(folder, 'old');
  mkdirSync(data);
  const old = new DatabaseSync(join(data, 'heron.db'));
  old.exec(`${MIGRATIONS[0]}; PRAGMA user_version = 1;
    INSERT INTO sources (id, kind, title, tags, hash, created_at, updated_at)
      VALUES ('a', 'pdf', 'Vārsti', '["x"]', 'h', '2026', '2026')`);
  old.close();
  app.close();
  app = createApp({ data, site: folder, auth: provider.options(URL_OF_SITE) });
  const anna = await signIn(ANNA);
  expect(await anna.get('/api/sources')).toEqual([]);
  const admin = await signIn(ADMIN);
  expect(await admin.get('/api/sources')).toMatchObject([
    { id: 'a', title: 'Vārsti', tags: ['x'], mine: true, shared: false, owner: 'Vadītāja' },
  ]);
});
