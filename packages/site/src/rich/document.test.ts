import { renderMarkdown } from '@heron/player/markdown';
import type { Lesson } from '@heron/schema';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLossless, toDocument, toMarkdown } from './document.ts';

const roundTrip = (markdown: string) => toMarkdown(toDocument(markdown));

describe('visual text editor', () => {
  it.each([
    ['marks', 'Teksts ar **treknu**, *slīpu*, ~~svītrotu~~ un `kodu`.'],
    ['headings', '# Virsraksts\n\nTeksts.\n\n## Mazāks'],
    ['lists', '- viens\n- divi\n  - iekšā\n- trīs'],
    ['a numbered list', '3. trešais\n4. ceturtais'],
    ['a link', '[Heron](https://example.com/a_b?c=1 "Nosaukums")'],
    ['formulas', 'Jauda $u = K_p \\cdot e$ un $\\frac{1}{2}$.'],
    ['a quote, a rule and code', '> Citāts\n\n---\n\n```st\nIF a THEN\n  b := $1;\nEND_IF\n```'],
    ['an image', '![Shēma](shema.png)'],
    ['a line break', 'viens\\\ndivi'],
    ['a table', '| A | B |\n| --- | :---: |\n| **1** | $\\tau$ |\n| | a\\|b |'],
    ['a formula with | in a table', '| A |\n| --- |\n| $\\left\\|x\\right\\|$ |'],
  ])('keeps %s', (_name, markdown) => {
    expect(renderMarkdown(roundTrip(markdown))).toBe(renderMarkdown(markdown));
    expect(isLossless(markdown)).toBe(true);
  });

  it('keeps every text of the sample lesson', () => {
    const lesson = JSON.parse(
      readFileSync(new URL('../../../../examples/pid-ievads.json', import.meta.url), 'utf8'),
    ) as Lesson;
    const texts = lesson.pages
      .flatMap((page) => page.blocks)
      .flatMap((block) => ('markdown' in block ? [block.markdown] : []));
    expect(texts.length).toBeGreaterThan(10);
    expect(texts.filter((text) => !isLossless(text))).toEqual([]);
  });

  it('keeps signs that have a meaning in Markdown as they are', () => {
    const signs = '5 * 3 * 2, a_b_c, [x], 1. punkts, cena $5 un $6, # zīme, <b>, 2 | 3';
    const document = toDocument('x');
    const node = document.type.schema.nodeFromJSON({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: signs }] }],
    });
    expect(toDocument(toMarkdown(node)).textContent).toBe(signs);
    expect(toDocument(toMarkdown(node)).eq(node)).toBe(true);
  });

  it('leaves out formulas that are still empty', () => {
    const schema = toDocument('x').type.schema;
    const formula = { type: 'formula', attrs: { latex: ' ' } };
    const text = { type: 'text', text: 'A' };
    const node = schema.nodeFromJSON({
      type: 'doc',
      content: [{ type: 'paragraph', content: [text, formula] }],
    });
    expect(toMarkdown(node)).toBe('A');
  });
});
