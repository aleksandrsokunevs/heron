import { expect, it } from 'vitest';
import type { Block, Lesson } from './lesson.ts';
import { lessonFor, type Target } from './targets.ts';

const text = (id: string, visibleIn?: Target[]): Block => ({
  id,
  type: 'text',
  markdown: id,
  ...(visibleIn && { visibleIn }),
});
const note: Block = { id: 'note', type: 'teacherNote', markdown: 'x', visibleIn: ['training'] };
const lesson: Lesson = {
  schemaVersion: 0,
  id: 'l',
  title: 'L',
  language: 'lv',
  meta: { authors: ['A'], rightsHolder: 'A', license: 'CC0-1.0', createdAt: '2026-12-04' },
  pages: [
    { id: 'p1', title: '1', blocks: [text('both'), text('t', ['training']), note] },
    { id: 'p2', title: '2', blocks: [text('p', ['presentation'])] },
    { id: 'p3', title: '3', visibleIn: ['training'], blocks: [text('t3')] },
  ],
};
const ids = (target: Target) =>
  lessonFor(lesson, target).pages.map((p) => [p.id, ...p.blocks.map((b) => b.id)]);

it('removes other content, teacher notes and empty pages from the training file', () => {
  expect(ids('training')).toEqual([
    ['p1', 'both', 't'],
    ['p3', 't3'],
  ]);
  expect(JSON.stringify(lessonFor(lesson, 'training'))).not.toContain('visibleIn');
});

it('keeps teacher notes in the presentation whatever their visibleIn', () => {
  expect(ids('presentation')).toEqual([
    ['p1', 'both', 'note'],
    ['p2', 'p'],
  ]);
});
