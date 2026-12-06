import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AiError, type AiProvider } from '@heron/ai';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Accounts } from './accounts.ts';
import { AiDrafts, today } from './ai.ts';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import type { DraftAnswer, User } from './types.ts';

const LESSON = {
  title: 'Spiediens',
  pages: [{ title: 'Ievads', blocks: [{ type: 'text', markdown: 'Teksts.' }] }],
};
const WRONG = { title: 'Spiediens', pages: [{ title: 'Ievads', blocks: [] }] };

/** Answers in turn; remembers the prompts. */
function fakeAi(...answers: (string | AiError)[]) {
  const prompts: string[] = [];
  const provider: AiProvider = {
    name: 'Tests',
    generate: async (prompt) => {
      prompts.push(prompt);
      const next = answers.shift() ?? JSON.stringify(LESSON);
      if (next instanceof AiError) throw next;
      return next;
    },
  };
  return { provider, prompts };
}

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'heron-'));
  writeFileSync(join(folder, 'index.html'), '<p>site</p>');
});
afterEach(() => rmSync(folder, { recursive: true }));

const request = { topic: 'Spiediens', minutes: 45 };
const noChoice = { hidden: [], picked: [] };

describe('AiDrafts', () => {
  function setup(provider: AiProvider | null, limit = 2) {
    const db = openDatabase(join(folder, 'data'));
    const accounts = new Accounts(db);
    const person = (subject: string) =>
      accounts.enter({ subject, name: subject, email: '', admin: false }) as User;
    return {
      drafter: new AiDrafts(db, provider, { dailyLimit: limit }),
      anna: person('anna'),
      juris: person('juris'),
      db,
    };
  }

  it('counts drafts for each person and day', async () => {
    const { drafter, anna, juris, db } = setup(fakeAi().provider);
    expect(drafter.status(anna.id)).toEqual({
      available: true,
      provider: 'Tests',
      remaining: 2,
      limit: 2,
    });
    await drafter.lesson(anna, noChoice, request);
    await drafter.lesson(anna, noChoice, request);
    await expect(drafter.lesson(anna, noChoice, request)).rejects.toMatchObject({
      problem: 'limit',
    });
    expect(drafter.status(anna.id).remaining).toBe(0);
    // Someone else has a limit of their own.
    expect(drafter.status(juris.id).remaining).toBe(2);
    await drafter.lesson(juris, noChoice, request);
    db.close();
  });

  it('gives the lesson with the name of the person and today', async () => {
    const { drafter, anna, db } = setup(fakeAi().provider);
    const answer = (await drafter.lesson(anna, noChoice, request)) as {
      lesson: { meta: unknown; date: string };
    };
    expect(answer.lesson.date).toBe(today());
    expect(answer.lesson.meta).toMatchObject({ authors: ['anna'], rightsHolder: 'anna' });
    db.close();
  });

  it('leaves out models that the person does not want', async () => {
    const { provider, prompts } = fakeAi();
    const { drafter, anna, db } = setup(provider);
    await drafter.lesson(anna, { hidden: ['pid-step'], picked: [] }, request);
    expect(prompts[0]).not.toContain('### pid-step');
    expect(prompts[0]).toContain('### cylinder');
    db.close();
  });

  it('asks once more with the issues, then gives up', async () => {
    const fixed = fakeAi(JSON.stringify(WRONG), JSON.stringify(LESSON));
    const first = setup(fixed.provider);
    expect(await first.drafter.lesson(first.anna, noChoice, request)).toHaveProperty('lesson');
    expect(fixed.prompts[1]).toContain('pages[0].blocks: lapā vajag vismaz vienu bloku');
    // Both tries are one draft.
    expect(first.drafter.status(first.anna.id).remaining).toBe(1);
    first.db.close();

    const broken = fakeAi(JSON.stringify(WRONG), 'nav JSON');
    const second = setup(broken.provider);
    const answer = (await second.drafter.lesson(second.juris, noChoice, request)) as DraftAnswer;
    expect(answer).toEqual({
      issues: [{ path: '', message: 'atbildē nav JSON objekta' }],
      answer: 'nav JSON',
    });
    second.db.close();
  });

  it('turns problems of the service into refusals and still counts them', async () => {
    const { drafter, anna, db } = setup(fakeAi(new AiError('quota')).provider);
    await expect(drafter.lesson(anna, noChoice, request)).rejects.toMatchObject({
      problem: 'quota',
    });
    expect(drafter.status(anna.id).remaining).toBe(1);
    db.close();
  });

  it('makes one draft at a time for each person', async () => {
    const waiting: (() => void)[] = [];
    const provider: AiProvider = {
      name: 'Lēns',
      generate: () => new Promise((resolve) => waiting.push(() => resolve(JSON.stringify(LESSON)))),
    };
    const { drafter, anna, juris, db } = setup(provider, 5);
    const first = drafter.lesson(anna, noChoice, request);
    await expect(drafter.lesson(anna, noChoice, request)).rejects.toMatchObject({
      problem: 'busy',
    });
    const other = drafter.lesson(juris, noChoice, request);
    waiting.forEach((resolve) => resolve());
    await Promise.all([first, other]);
    // When it is ready, the next one can begin.
    const next = drafter.lesson(anna, noChoice, request);
    waiting.at(-1)?.();
    await next;
    db.close();
  });

  it('asks with the settings, which an administrator can change', async () => {
    const options: unknown[] = [];
    const provider: AiProvider = {
      name: 'Tests',
      generate: async (_, given) => {
        options.push({ model: given?.model, thinking: given?.thinking });
        return JSON.stringify(LESSON);
      },
    };
    const { drafter, anna, db } = setup(provider, 3);
    expect(drafter.view()).toEqual({
      settings: { model: 'gemini-flash-latest', thinking: 'medium', dailyLimit: 3 },
      defaults: { model: 'gemini-flash-latest', thinking: 'medium', dailyLimit: 3 },
      key: true,
    });
    await drafter.lesson(anna, noChoice, request);
    drafter.saveSettings({ model: 'gemini-cits', thinking: 'high', dailyLimit: 1 });
    expect(drafter.status(anna.id)).toMatchObject({ remaining: 0, limit: 1 });
    drafter.saveSettings({ model: 'gemini-cits', thinking: 'high', dailyLimit: 2 });
    await drafter.lesson(anna, noChoice, request);
    expect(options).toEqual([
      { model: 'gemini-flash-latest', thinking: 'medium' },
      { model: 'gemini-cits', thinking: 'high' },
    ]);
    db.close();
  });

  it('is unavailable without a key', async () => {
    const { drafter, anna, db } = setup(null);
    expect(drafter.status(anna.id).available).toBe(false);
    await expect(drafter.lesson(anna, noChoice, request)).rejects.toMatchObject({
      problem: 'unavailable',
    });
    db.close();
  });
});

describe('AiDrafts jobs', () => {
  it('makes a draft in the background for its owner only', async () => {
    const db = openDatabase(join(folder, 'data'));
    const accounts = new Accounts(db);
    const anna = accounts.enter({ subject: 'anna', name: 'anna', email: '', admin: false }) as User;
    const juris = accounts.enter({
      subject: 'juris',
      name: 'juris',
      email: '',
      admin: false,
    }) as User;
    let answer = (_: string) => {};
    const provider: AiProvider = {
      name: 'Lēns',
      generate: () => new Promise((resolve) => (answer = resolve)),
    };
    const drafter = new AiDrafts(db, provider, { dailyLimit: 5 });
    const id = drafter.start(anna, noChoice, request);
    expect(drafter.job(anna.id, id)).toEqual({ working: true });
    expect(() => drafter.job(juris.id, id)).toThrow('missing');
    expect(drafter.cancel(juris.id, id)).toBe(false);
    expect(() => drafter.start(anna, noChoice, request)).toThrow('busy');
    answer(JSON.stringify(LESSON));
    await new Promise((resolve) => setTimeout(resolve));
    expect(drafter.job(anna.id, id)).toHaveProperty('answer.lesson.title', 'Spiediens');
    db.close();
  });

  it('stops a draft that is cancelled and tells about failures', async () => {
    const db = openDatabase(join(folder, 'data'));
    const anna = new Accounts(db).enter({
      subject: 'anna',
      name: 'anna',
      email: '',
      admin: false,
    }) as User;
    let stopped = false;
    const provider: AiProvider = {
      name: 'Lēns',
      generate: (_, { signal } = {}) =>
        new Promise((_resolve, reject) =>
          signal?.addEventListener('abort', () => {
            stopped = true;
            reject(new AiError('unavailable'));
          }),
        ),
    };
    const drafter = new AiDrafts(db, provider, { dailyLimit: 5 });
    const id = drafter.start(anna, noChoice, request);
    expect(drafter.cancel(anna.id, id)).toBe(true);
    expect(stopped).toBe(true);
    expect(() => drafter.job(anna.id, id)).toThrow('missing');

    const failing = new AiDrafts(db, fakeAi(new AiError('quota')).provider, { dailyLimit: 5 });
    await new Promise((resolve) => setTimeout(resolve));
    const next = failing.start(anna, noChoice, request);
    await new Promise((resolve) => setTimeout(resolve));
    expect(failing.job(anna.id, next)).toEqual({ problem: 'quota' });
    db.close();
  });
});

describe('/api/ai', () => {
  it('drafts a lesson and checks the request', async () => {
    const app = createApp({
      data: join(folder, 'data'),
      site: folder,
      auth: null,
      ai: { provider: fakeAi().provider, dailyLimit: 1 },
    });
    const post = (body: unknown) =>
      app.request('/api/ai/lesson', { method: 'POST', body: JSON.stringify(body) });
    expect((await (await app.request('/api/ai')).json()) as unknown).toMatchObject({
      available: true,
      remaining: 1,
    });
    expect((await post({ topic: '', minutes: 45 })).status).toBe(400);
    expect((await post({ topic: 'x', minutes: 5 })).status).toBe(400);
    const response = await post({ topic: 'Spiediens', details: '1. kurss', minutes: 45 });
    expect(response.status).toBe(202);
    const { id } = (await response.json()) as { id: string };
    let ready = await app.request(`/api/ai/lesson/${id}`);
    while (ready.status === 202) ready = await app.request(`/api/ai/lesson/${id}`);
    expect(ready.status).toBe(200);
    expect((await ready.json()) as unknown).toHaveProperty('answer.lesson.title', 'Spiediens');
    // Asking again gives the same, in case the answer got lost on the way.
    expect((await app.request(`/api/ai/lesson/${id}`)).status).toBe(200);
    expect((await app.request(`/api/ai/lesson/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await app.request(`/api/ai/lesson/${id}`)).status).toBe(404);
    const again = await post(request);
    expect(again.status).toBe(429);
    expect(await again.json()).toEqual({ problem: 'limit' });
    app.close();
  });

  it('says that there is no AI without a key', async () => {
    const app = createApp({ data: join(folder, 'data'), site: folder, auth: null });
    expect((await (await app.request('/api/ai')).json()) as unknown).toMatchObject({
      available: false,
    });
    const response = await app.request('/api/ai/lesson', {
      method: 'POST',
      body: JSON.stringify(request),
    });
    expect(response.status).toBe(503);
    app.close();
  });
});
