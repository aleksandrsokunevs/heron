import type { Block, Page } from '@heron/schema';
import { expect, it } from 'vitest';
import { arrange, imageLimit } from './arrange.ts';

const text = (id: string): Block => ({ id, type: 'text', markdown: id });
const image = (id: string): Block => ({ id, type: 'image', src: 'a.png', alt: 'A' });
const model = { id: 'm', type: 'model', model: 'pid-step', version: 1, config: {} } as const;
const note: Block = { id: 'n', type: 'teacherNote', markdown: 'x' };
const columns = (blocks: Block[], layout?: Page['layout']) =>
  arrange({ id: 'p', title: 'P', blocks, ...(layout && { layout }) }).columns.map((column) =>
    column.map((block) => block.id),
  );

it('puts images on the chosen side and divides other blocks in halves', () => {
  const blocks = [text('a'), image('i'), note, text('b')];
  expect(columns(blocks)).toEqual([['a', 'i', 'b']]);
  expect(columns(blocks, 'image-left')).toEqual([['i'], ['a', 'b']]);
  expect(columns(blocks, 'image-right')).toEqual([['a', 'b'], ['i']]);
  expect(columns(blocks, 'columns')).toEqual([['a', 'i'], ['b']]);
});

it('stays in one column when a half would be empty or a model needs the width', () => {
  expect(columns([text('a')], 'image-left')).toEqual([['a']]);
  expect(columns([text('a')], 'columns')).toEqual([['a']]);
  const page: Page = { id: 'p', title: 'P', layout: 'columns', blocks: [text('a'), model] };
  expect(arrange(page)).toEqual({ columns: [[model]], aside: [text('a')] });
});

it('gives an image the whole slide only if nothing else is in the column', () => {
  expect(imageLimit([image('i')])).toBe(490);
  expect(imageLimit([image('i'), text('a')])).toBe(300);
});
