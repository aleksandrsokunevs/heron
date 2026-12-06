import { fileURLToPath } from 'node:url';
import { gemini } from '@heron/ai/gemini';
import { readAuth } from './auth.ts';
import { listen } from './listen.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const data = process.env['HERON_DATA'] ?? here('../../../data');
const site = process.env['HERON_SITE'] ?? here('../../site/dist');
const hostname = process.env['HOST'] ?? '127.0.0.1';

const auth = readAuth(process.env, hostname);

const key = process.env['GEMINI_API_KEY'];
const ai = {
  provider: key ? gemini({ apiKey: key }) : null,
  // Only defaults: an administrator can change them on the page of the account.
  model: process.env['GEMINI_MODEL'] || undefined,
  dailyLimit: Number(process.env['HERON_AI_DAILY_LIMIT'] || 20),
};

const { port, stop } = await listen({
  data,
  site,
  auth,
  ai,
  hostname,
  port: Number(process.env['PORT'] ?? 8080),
});
console.log(
  `Heron: http://${hostname}:${port}, data in ${data}, ${auth ? `sign-in at ${auth.issuer}` : 'without sign-in'}, ${ai.provider ? 'with' : 'without'} Gemini`,
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void stop().then(() => process.exit(0)));
}
