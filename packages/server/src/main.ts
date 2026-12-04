import { fileURLToPath } from 'node:url';
import { readAuth } from './auth.ts';
import { listen } from './listen.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const data = process.env['HERON_DATA'] ?? here('../../../data');
const site = process.env['HERON_SITE'] ?? here('../../site/dist');
const hostname = process.env['HOST'] ?? '127.0.0.1';

const auth = readAuth(process.env, hostname);

const { port, stop } = await listen({
  data,
  site,
  auth,
  hostname,
  port: Number(process.env['PORT'] ?? 8080),
});
console.log(
  `Heron: http://${hostname}:${port}, data in ${data}, ${auth ? `sign-in at ${auth.issuer}` : 'without sign-in'}`,
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void stop().then(() => process.exit(0)));
}
