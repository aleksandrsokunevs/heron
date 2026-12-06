import { describe, expect, it } from 'vitest';
import { gemini } from './gemini.ts';
import { AiError } from './provider.ts';

type Call = { url: string; init: RequestInit };

function fake(status: number, body: unknown) {
  const calls: Call[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { calls, send };
}

const reply = (text: string, finishReason = 'STOP') => ({
  candidates: [{ content: { parts: [{ text: 'domā…', thought: true }, { text }] }, finishReason }],
});

async function problemOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof AiError ? error.problem : 'other';
  }
  return 'none';
}

describe('gemini', () => {
  it('sends the prompt with the key in a header and returns the text without thoughts', async () => {
    const { calls, send } = fake(200, reply('{"title":"x"}'));
    const ai = gemini({ apiKey: 'slepens', model: 'gemini-test', fetch: send });
    expect(await ai.generate('Sveiki', { json: true })).toBe('{"title":"x"}');
    const [call] = calls;
    expect(call?.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent',
    );
    expect(call?.url).not.toContain('slepens');
    expect((call?.init.headers as Record<string, string>)['x-goog-api-key']).toBe('slepens');
    const body = JSON.parse(String(call?.init.body));
    expect(body.contents[0].parts[0].text).toBe('Sveiki');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'medium' });
  });

  it('takes the model and the thinking level of each request', async () => {
    const { calls, send } = fake(200, reply('a'));
    const ai = gemini({ apiKey: 'k', fetch: send });
    await ai.generate('b', { model: 'gemini-cits', thinking: 'high' });
    await ai.generate('b', { thinking: 'default' });
    expect(calls[0]?.url).toContain('/gemini-cits:generateContent');
    expect(JSON.parse(String(calls[0]?.init.body)).generationConfig.thinkingConfig).toEqual({
      thinkingLevel: 'high',
    });
    expect(calls[1]?.url).toContain('/gemini-flash-latest:generateContent');
    expect(JSON.parse(String(calls[1]?.init.body)).generationConfig.thinkingConfig).toBeUndefined();
  });

  it('asks without a thinking level when the model does not know it', async () => {
    const bodies: { generationConfig: { thinkingConfig?: unknown } }[] = [];
    const send = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as (typeof bodies)[number];
      bodies.push(body);
      return body.generationConfig.thinkingConfig
        ? new Response('{}', { status: 400 })
        : new Response(JSON.stringify(reply('labi')));
    }) as typeof fetch;
    const ai = gemini({ apiKey: 'k', fetch: send });
    expect(await ai.generate('x')).toBe('labi');
    expect(await ai.generate('y')).toBe('labi');
    // It remembers.
    expect(bodies.map((body) => Boolean(body.generationConfig.thinkingConfig))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('uses the latest Flash model by default', async () => {
    const { calls, send } = fake(200, reply('a'));
    await gemini({ apiKey: 'k', fetch: send }).generate('b');
    expect(calls[0]?.url).toContain('/gemini-flash-latest:generateContent');
    expect(
      JSON.parse(String(calls[0]?.init.body)).generationConfig.responseMimeType,
    ).toBeUndefined();
  });

  it('names each problem', async () => {
    const ask = (status: number, body: unknown) =>
      problemOf(gemini({ apiKey: 'k', fetch: fake(status, body).send, retries: [] }).generate('x'));
    expect(await ask(429, {})).toBe('quota');
    expect(await ask(503, {})).toBe('unavailable');
    // A model that does not know the thinking level is asked once more without it.
    expect(await ask(400, {})).toBe('failed');
    expect(await ask(200, { promptFeedback: { blockReason: 'SAFETY' } })).toBe('refused');
    expect(await ask(200, reply('', 'SAFETY'))).toBe('refused');
    expect(await ask(200, reply('{"tit', 'MAX_TOKENS'))).toBe('long');
    expect(await ask(200, {})).toBe('failed');
  });

  it('tries again when the model is overloaded', async () => {
    const statuses = [503, 500, 200];
    let calls = 0;
    const send = (async () => {
      const status = statuses[calls++] ?? 200;
      return new Response(JSON.stringify(status === 200 ? reply('labi') : {}), { status });
    }) as typeof fetch;
    expect(await gemini({ apiKey: 'k', fetch: send, retries: [1, 1] }).generate('x')).toBe('labi');
    expect(calls).toBe(3);
    calls = 0;
    const once = gemini({ apiKey: 'k', fetch: send, retries: [1] });
    expect(await problemOf(once.generate('x'))).toBe('unavailable');
    expect(calls).toBe(2);
  });

  it('gives up when the service does not answer in time', async () => {
    const send = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch;
    const ai = gemini({ apiKey: 'k', fetch: send, timeLimit: 20 });
    expect(await problemOf(ai.generate('x'))).toBe('unavailable');
  });
});
