import { expect, it } from 'vitest';
import type { Lesson } from '@heron/schema';
import { readFileSync } from 'node:fs';
import { fullSlides } from './slide-size.ts';

const sample = () =>
  JSON.parse(
    readFileSync(new URL('../../../examples/pid-ievads.json', import.meta.url), 'utf8'),
  ) as Lesson;

it('warns about a slide that does not fit 1280 × 720, counted among the slides', () => {
  const lesson = sample();
  expect(fullSlides(lesson)).toEqual([]);
  const third = lesson.pages[2];
  third?.blocks.splice(0, Infinity, {
    id: 'gars',
    type: 'text',
    markdown: 'Teikums, kas aizņem vietu.\n\n'.repeat(20),
  });
  expect(fullSlides(lesson)).toMatchObject([{ slide: 3, title: third?.title }]);
});

it('ignores text that only the training file shows', () => {
  const lesson = sample();
  lesson.pages[2]?.blocks.push({
    id: 'gars',
    visibleIn: ['training'],
    type: 'text',
    markdown: 'Teikums, kas aizņem vietu.\n\n'.repeat(20),
  });
  expect(fullSlides(lesson)).toEqual([]);
});
