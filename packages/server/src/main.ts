import { fileURLToPath } from 'node:url';
import { listen } from './listen.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const data = process.env['HERON_DATA'] ?? here('../../../data');
const site = process.env['HERON_SITE'] ?? here('../../site/dist');
const hostname = process.env['HOST'] ?? '127.0.0.1';

const { port, stop } = await listen({
  data,
  site,
  hostname,
  port: Number(process.env['PORT'] ?? 8080),
});
console.log(`Heron: http://${hostname}:${port}, data in ${data}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void stop().then(() => process.exit(0)));
}
