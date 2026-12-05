import { buildHtml, fileName, hasSql, type Sqlite } from '@heron/export/build';
import { embedBrand } from '@heron/player/embed';
import { lessonFor, type Brand, type Lesson, type Target } from '@heron/schema';
import { loadBrand } from './brand-store.ts';
import { embeddedAssets, withImages } from './library/images.ts';

function save(name: string, content: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export const saveJson = (name: string, value: unknown) =>
  save(name, `${JSON.stringify(value, null, 2)}\n`, 'application/json');

/** The source file has the images inside. Rejects if one of them cannot be loaded. */
export const downloadJson = async (lesson: Lesson): Promise<void> =>
  saveJson(`${lesson.id || 'nodarbiba'}.json`, await withImages(lesson));

export const downloadBrand = (brand: Brand) => saveJson('skolas-zimols.json', brand);

async function load(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(String(response.status));
  return response.text();
}

/** sql.js, as the command line puts it into a file with an SQL block. */
async function loadSqlite(): Promise<Sqlite> {
  const [script, wasm, licence] = await Promise.all(
    ['sqlite.js', 'sqlite.wasm.txt', 'sqlite-licence.txt'].map((name) => load(`templates/${name}`)),
  );
  return { script: script ?? '', wasm: wasm ?? '', licence: licence ?? '' };
}

/** Makes the same file as `heron export`. Rejects if the player or an image cannot be loaded. */
export async function downloadHtml(lesson: Lesson, target: Target): Promise<void> {
  const seen = lessonFor(lesson, target);
  const [template, assets, brand, sqlite] = await Promise.all([
    load(`templates/${target}.html`),
    embeddedAssets(seen),
    loadBrand(),
    hasSql(seen) ? loadSqlite() : undefined,
  ]);
  const html = buildHtml(template, lesson, target, { assets, brand, sqlite });
  save(fileName(lesson.id, target), html, 'text/html');
}

/** A finished lesson of the site, with the look of the school. */
export async function downloadSample(lesson: Lesson, target: Target): Promise<void> {
  const name = fileName(lesson.id, target);
  const [html, brand] = await Promise.all([load(`lessons/${name}`), loadBrand()]);
  save(name, brand ? embedBrand(html, brand) : html, 'text/html');
}
