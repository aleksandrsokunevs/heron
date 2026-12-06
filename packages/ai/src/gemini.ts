// Google Gemini over its REST API, without the SDK. Only the server calls it: the key never
// reaches the browser.
import { AiError, DEFAULT_THINKING, type AiProvider } from './provider.ts';

export const GEMINI_MODEL = 'gemini-flash-latest';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
/** A whole lesson can take a few minutes; the server makes it in the background. */
const TIME_LIMIT = 240_000;
const MAX_OUTPUT = 32_768;
/** Pauses before asking again when the service is busy. */
const RETRIES = [3000, 10_000];

const wait = (time: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) reject(new AiError('unavailable', String(signal.reason)));
    const timer = setTimeout(resolve, time);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new AiError('unavailable', String(signal.reason)));
    });
  });

export type GeminiOptions = {
  apiKey: string;
  model?: string | undefined;
  fetch?: typeof fetch;
  timeLimit?: number;
  /** Pauses before each new try when the service is busy. */
  retries?: number[];
};

type Answer = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
};

export function gemini({
  apiKey,
  model = GEMINI_MODEL,
  fetch: send = fetch,
  timeLimit = TIME_LIMIT,
  retries = RETRIES,
}: GeminiOptions): AiProvider {
  /** Models that do not know a thinking level: they are asked without it. */
  const unthinking = new Set<string>();
  return {
    name: 'Google Gemini',
    async generate(prompt, options = {}) {
      const { json = false, signal, thinking: level = DEFAULT_THINKING } = options;
      const name = options.model || model;
      const thinking = () => level !== 'default' && !unthinking.has(name);
      const timeout = AbortSignal.timeout(timeLimit);
      const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const body = () =>
        JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: MAX_OUTPUT,
            ...(json && { responseMimeType: 'application/json' }),
            ...(thinking() && { thinkingConfig: { thinkingLevel: level } }),
          },
        });
      let response: Response;
      for (let attempt = 0; ; attempt++) {
        try {
          response = await send(`${ENDPOINT}/${encodeURIComponent(name)}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: body(),
            signal: stop,
          });
        } catch (error) {
          throw new AiError('unavailable', String(error));
        }
        if (response.status === 400 && thinking()) {
          console.error(`AI: ${name} does not take a thinking level, asking without it`);
          unthinking.add(name);
          attempt--;
          continue;
        }
        // An overloaded model often answers a moment later.
        if (response.status < 500 || attempt >= retries.length) break;
        console.error(`AI: Gemini ${response.status}, trying again`);
        await wait(retries[attempt] ?? 0, stop);
      }
      if (response.status === 429) throw new AiError('quota');
      if (response.status >= 500) throw new AiError('unavailable', String(response.status));
      if (!response.ok) throw new AiError('failed', String(response.status));
      const answer = (await response.json().catch(() => ({}))) as Answer;
      if (answer.promptFeedback?.blockReason) {
        throw new AiError('refused', answer.promptFeedback.blockReason);
      }
      const [candidate] = answer.candidates ?? [];
      const text = (candidate?.content?.parts ?? [])
        .filter((part) => !part.thought)
        .map((part) => part.text ?? '')
        .join('');
      if (candidate?.finishReason === 'MAX_TOKENS') throw new AiError('long');
      if (!text) throw new AiError(candidate?.finishReason ? 'refused' : 'failed');
      return text;
    },
  };
}
