import type { Block, Lesson, Page } from './lesson.ts';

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
  const { $schema: _schema, titleSlide, ...rest } = lesson;
  const pages = lesson.pages
    .filter((page) => isVisible(page, target))
    .map(({ visibleIn: _page, layout, ...page }) => ({
      ...page,
      ...(layout && target === 'presentation' && { layout }),
      blocks: page.blocks
        .filter((block) => blockIsVisible(block, target))
        .map(({ visibleIn: _block, ...block }) => block as Block),
    }))
    .filter((page) => page.blocks.length > 0);
  return { ...rest, ...(titleSlide && target === 'presentation' && { titleSlide }), pages };
}

export const TITLE_SLIDE_ID = 'title-slide';

/** `page` is null for the opening slide, which is made from the lesson itself. */
export type Slide = { id: string; title: string; page: Page | null };

/** Slides of a lesson that `lessonFor` has prepared for the presentation. */
export const slidesOf = ({ title, titleSlide, pages }: Lesson): Slide[] => [
  ...(titleSlide ? [{ id: TITLE_SLIDE_ID, title, page: null }] : []),
  ...pages.map((page) => ({ id: page.id, title: page.title, page })),
];
