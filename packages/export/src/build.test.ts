import type { Lesson } from '@heron/schema';
import { expect, it } from 'vitest';
import { buildHtml } from './build.ts';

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
