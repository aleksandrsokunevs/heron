import type { Block, Lesson } from './lesson.ts';

/** What a lesson is exported for: self-study by a learner, or slides in the classroom. */
export const TARGETS = ['training', 'presentation'] as const;
export type Target = (typeof TARGETS)[number];

type Visible = { visibleIn?: Target[] | undefined };

const isVisible = ({ visibleIn }: Visible, target: Target) => visibleIn?.includes(target) ?? true;

/** Teacher notes belong to the presentation only, whatever their `visibleIn` says. */
const blockIsVisible = (block: Block, target: Target) =>
  block.type === 'teacherNote' ? target === 'presentation' : isVisible(block, target);

/**
 * The lesson as one target sees it. Everything else is removed, not hidden, so that teacher notes
 * can never be found in the file of a learner. Pages without any content left are dropped.
 */
export function lessonFor(lesson: Lesson, target: Target): Lesson {
  const { $schema: _schema, ...rest } = lesson;
  const pages = lesson.pages
    .filter((page) => isVisible(page, target))
    .map(({ visibleIn: _page, ...page }) => ({
      ...page,
      blocks: page.blocks
        .filter((block) => blockIsVisible(block, target))
        .map(({ visibleIn: _block, ...block }) => block as Block),
    }))
    .filter((page) => page.blocks.length > 0);
  return { ...rest, pages };
}
