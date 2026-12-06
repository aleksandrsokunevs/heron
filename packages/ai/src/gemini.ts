// Google Gemini over its REST API, without the SDK. Only the server calls it: the key never
// reaches the browser.
import { AiError, type AiProvider } from './provider.ts';

export const GEMINI_MODEL = 'gemini-flash-latest';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
/** A whole lesson takes a while, but a tunnel in front of the server closes after 100 s. */
const TIME_LIMIT = 90_000;
const MAX_OUTPUT = 32_768;

export type GeminiOptions = {
  apiKey: string;
  model?: string | undefined;
  fetch?: typeof fetch;
  timeLimit?: number;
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
}: GeminiOptions): AiProvider {
  return {
    name: 'Google Gemini',
    async generate(prompt, { json = false, signal } = {}) {
      const timeout = AbortSignal.timeout(timeLimit);
      let response: Response;
      try {
        response = await send(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: MAX_OUTPUT,
              ...(json && { responseMimeType: 'application/json' }),
            },
          }),
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
      } catch (error) {
        throw new AiError('unavailable', String(error));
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
