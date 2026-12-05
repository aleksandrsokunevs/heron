import type { Lesson } from '@heron/schema';
import { expect, it } from 'vitest';
import { buildHtml, completeTemplate } from './build.ts';

const FAMILIES = ['KaTeX_Main', 'KaTeX_Caligraphic', 'KaTeX_Fraktur', 'KaTeX_SansSerif'];
const template = `<!--heron:head--><style>${FAMILIES.map(
  (name) =>
    `@font-face{font-display:block;font-family:${name};src:url(data:font)}.${name}{color:red}`,
).join('')}</style><!--heron:lesson-->`;

const fontsFor = (latex: string) => {
  const lesson = {
    id: 'l',
    title: 'L',
    meta: { authors: ['A'] },
    pages: [{ id: 'p', title: 'P', blocks: [{ id: 'b', type: 'formula', latex }] }],
  } as unknown as Lesson;
  const html = buildHtml(template, lesson, 'training');
  expect(html).toContain('.KaTeX_Fraktur{color:red}');
  return FAMILIES.filter((name) => html.includes(`font-family:${name}`));
};

it('leaves out formula fonts that the lesson does not use', () => {
  expect(fontsFor('F = p \\cdot A')).toEqual(['KaTeX_Main']);
  expect(fontsFor('\\mathcal{L}')).toEqual(['KaTeX_Main', 'KaTeX_Caligraphic']);
  expect(fontsFor('\\textsf{a} + \\frak{b}')).toEqual([
    'KaTeX_Main',
    'KaTeX_Fraktur',
    'KaTeX_SansSerif',
  ]);
  expect(fontsFor('𝓛')).toEqual(FAMILIES);
});

it('puts SQLite only into files with an SQL block, and only they may compile WebAssembly', () => {
  const page = completeTemplate(template, 'Heron: EUPL-1.2');
  const lessonWith = (block: object) =>
    ({
      id: 'l',
      title: 'L',
      meta: { authors: ['A'] },
      pages: [{ id: 'p', title: 'P', blocks: [block] }],
    }) as unknown as Lesson;
  const sqlite = { script: 'var initSqlJs = 1;', wasm: 'AGFzbQ==', licence: '## sql.js (MIT)' };
  const sql = lessonWith({ id: 'q', type: 'sql', task: 'T', setup: 'CREATE TABLE t (a);' });

  const plain = buildHtml(page, lessonWith({ id: 'b', type: 'text', markdown: 'x' }), 'training', {
    sqlite,
  });
  expect(plain).not.toContain('wasm-unsafe-eval');
  expect(plain).not.toContain('initSqlJs');

  const html = buildHtml(page, sql, 'training', { sqlite });
  expect(html).toContain("script-src 'unsafe-inline' 'wasm-unsafe-eval'");
  expect(html).toContain('<script>var initSqlJs = 1;</script>');
  expect(html).toContain('id="heron-sqlite">AGFzbQ==</script>');
  expect(html).toMatch(/id="heron-licences">\n## sql\.js \(MIT\)\n\nHeron: EUPL-1\.2/);
  expect(() => buildHtml(page, sql, 'training')).toThrow('needs SQLite');
});

it('lets only files with a code block start workers', () => {
  const page = completeTemplate(template, '');
  const lesson = (block: object) =>
    ({
      id: 'l',
      title: 'L',
      meta: { authors: ['A'] },
      pages: [{ id: 'p', title: 'P', blocks: [block] }],
    }) as unknown as Lesson;
  const code = { id: 'c', type: 'code', language: 'javascript', task: 'T' };
  expect(buildHtml(page, lesson(code), 'training')).toContain(
    "form-action 'none'; worker-src blob:",
  );
  expect(
    buildHtml(page, lesson({ id: 'b', type: 'text', markdown: 'x' }), 'training'),
  ).not.toContain('worker-src');
});
