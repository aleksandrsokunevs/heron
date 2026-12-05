import { exportLesson, readSqlite, readTemplate } from '@heron/export';
import { woff2Only } from '@heron/player/vite';
import { TARGETS, type BrandFont } from '@heron/schema';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const EXAMPLES = `${import.meta.dirname}/../../examples`;
const FONTS = `${import.meta.dirname}/node_modules/@fontsource`;

/** Open fonts (OFL-1.1) with all Latvian letters, ready to be put into a brand. */
function readFont(directory: string): BrandFont {
  const read = (file: string) => readFileSync(`${directory}/${file}`);
  const { family } = JSON.parse(read('metadata.json').toString()) as { family: string };
  const ranges = JSON.parse(read('unicode.json').toString()) as Record<string, string>;
  const key = directory.replace(/.*\//, '');
  // The first line of the licence; the package of Source Serif does not name the real owner.
  const copyright = key.startsWith('source-serif')
    ? 'Copyright 2014 - 2023 Adobe (http://www.adobe.com/)'
    : read('LICENSE')
        .toString()
        .trim()
        .split(/\n| \S+\.ttf:/)[0];
  return {
    name: family,
    notice: `${family}: ${copyright}, OFL-1.1`,
    faces: ([400, 700] as const).flatMap((weight) =>
      // Greek letters are needed for quantities like τ, but some of the fonts have none.
      ['latin', 'latin-ext', 'greek']
        .filter((subset) => subset in ranges)
        .map((subset) => ({
          weight,
          data: `data:font/woff2;base64,${read(`files/${key}-${subset}-${weight}-normal.woff2`).toString('base64')}`,
          unicodeRange: ranges[subset] ?? '',
        })),
    ),
  };
}

/** Finished sample lessons, and the empty players into which the editor puts a lesson. */
function generatedFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const target of TARGETS) files.set(`templates/${target}.html`, readTemplate(target));
  // SQLite for files with an SQL block and for the preview.
  const sqlite = readSqlite();
  files.set('templates/sqlite.js', sqlite.script);
  files.set('templates/sqlite.wasm.txt', sqlite.wasm);
  files.set('templates/sqlite-licence.txt', sqlite.licence);
  for (const name of readdirSync(EXAMPLES).filter((file) => file.endsWith('.json'))) {
    for (const file of exportLesson(`${EXAMPLES}/${name}`, TARGETS).files) {
      files.set(`lessons/${file.name}`, file.html);
    }
  }
  const fonts = readdirSync(FONTS).map((name) => ({ name, font: readFont(`${FONTS}/${name}`) }));
  for (const { name, font } of fonts) files.set(`fonts/${name}.json`, JSON.stringify(font));
  files.set(
    'fonts/index.json',
    JSON.stringify(fonts.map(({ name, font }) => ({ key: name, name: font.name }))),
  );
  return files;
}

const heronFiles: Plugin = {
  name: 'heron:files',
  configureServer(server) {
    const files = generatedFiles();
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').slice(1).replace(/[?#].*$/, '');
      const content = files.get(path);
      if (content === undefined) return next();
      const types: Record<string, string> = {
        json: 'application/json',
        js: 'text/javascript',
        txt: 'text/plain; charset=utf-8',
      };
      const type = types[path.replace(/.*\./, '')] ?? 'text/html; charset=utf-8';
      response.setHeader('Content-Type', type);
      response.end(content);
    });
  },
  generateBundle() {
    for (const [fileName, source] of generatedFiles()) {
      this.emitFile({ type: 'asset', fileName, source });
    }
  },
};

const page = (name: string) => `${import.meta.dirname}/${name}.html`;

export default defineConfig({
  root: import.meta.dirname,
  resolve: { alias: { jszip: `${import.meta.dirname}/src/library/jszip.ts` } },
  plugins: [woff2Only, heronFiles],
  // `pnpm start` runs the server with the source library.
  server: { proxy: { '/api': 'http://127.0.0.1:8080', '/auth': 'http://127.0.0.1:8080' } },
  build: {
    target: 'es2022',
    license: { fileName: 'licences.md' },
    rollupOptions: {
      input: [
        page('index'),
        page('edit'),
        page('brand'),
        page('library'),
        page('models'),
        page('login'),
        page('account'),
        page('feedback'),
        page('preview-training'),
        page('preview-presentation'),
      ],
    },
  },
});
