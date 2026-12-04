import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Every supported browser reads woff2, so the larger KaTeX fallback fonts are left out. */
export const katexWoff2Only: Plugin = {
  name: 'heron:katex-woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/katex[^/]*\.css/.test(id)) return null;
    return code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, '');
  },
};

/**
 * `vite build --mode <target>` makes the template of one target. Separate builds guarantee that
 * the file of a learner carries no presentation code and the other way round.
 */
export default defineConfig(({ mode }) => ({
  root: import.meta.dirname,
  plugins: [katexWoff2Only, viteSingleFile()],
  build: {
    outDir: `dist/${mode}`,
    rollupOptions: { input: `${import.meta.dirname}/${mode}.html` },
    license: { fileName: 'licences.md' },
    target: 'es2022',
  },
}));
