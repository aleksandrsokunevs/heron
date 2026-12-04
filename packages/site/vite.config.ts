import { exportLesson, readTemplate } from '@heron/export';
import { katexWoff2Only } from '@heron/player/vite';
import { TARGETS } from '@heron/schema';
import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const EXAMPLES = `${import.meta.dirname}/../../examples`;

/** Finished sample lessons, and the empty players into which the editor puts a lesson. */
function generatedFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const target of TARGETS) files.set(`templates/${target}.html`, readTemplate(target));
  for (const name of readdirSync(EXAMPLES).filter((file) => file.endsWith('.json'))) {
    for (const file of exportLesson(`${EXAMPLES}/${name}`, TARGETS).files) {
      files.set(`lessons/${file.name}`, file.html);
    }
  }
  return files;
}

const heronFiles: Plugin = {
  name: 'heron:files',
  configureServer(server) {
    const files = generatedFiles();
    server.middlewares.use((request, response, next) => {
      const html = files.get((request.url ?? '').slice(1).replace(/[?#].*$/, ''));
      if (html === undefined) return next();
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(html);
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
  plugins: [katexWoff2Only, heronFiles],
  build: {
    target: 'es2022',
    license: { fileName: 'licences.md' },
    rollupOptions: {
      input: [page('index'), page('edit'), page('preview-training'), page('preview-presentation')],
    },
  },
});
