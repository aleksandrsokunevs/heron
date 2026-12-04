import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { embedLesson } from './src/embed.ts';

const EXAMPLE = new URL('../../examples/pid-ievads.json', import.meta.url);

/** Every supported browser reads woff2, so the larger KaTeX fallback fonts are left out. */
const katexWoff2Only: Plugin = {
  name: 'heron:katex-woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/katex[^/]*\.css/.test(id)) return null;
    return code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, '');
  },
};

/** `pnpm dev` shows the example lesson; the build leaves the placeholders for the exporter. */
const devLesson: Plugin = {
  name: 'heron:dev-lesson',
  apply: 'serve',
  transformIndexHtml: (html) =>
    embedLesson(html, { lesson: JSON.parse(readFileSync(EXAMPLE, 'utf8')), assets: {} }),
  handleHotUpdate({ file, server }) {
    if (file.endsWith('/examples/pid-ievads.json')) server.ws.send({ type: 'full-reload' });
  },
  configureServer: (server) => void server.watcher.add(EXAMPLE.pathname),
};

export default defineConfig({
  root: import.meta.dirname,
  plugins: [katexWoff2Only, devLesson, viteSingleFile()],
  build: { license: { fileName: 'licences.md' }, target: 'es2022' },
});
