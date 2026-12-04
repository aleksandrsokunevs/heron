import { blockSchema, lessonFor, type Block, type Lesson, type Target } from '@heron/schema';
import { previewId, type Draft } from '../drafts.ts';
import { t } from '../messages.ts';

/** While the author is typing, a block can be unfinished; the rest of the lesson still shows. */
function showable(block: Block): Block {
  if (blockSchema.safeParse(block).success) return block;
  const { id, visibleIn } = block;
  return {
    id,
    type: 'text',
    markdown: `*${t('preview.unfinished')}*`,
    ...(visibleIn && { visibleIn }),
  };
}

export function previewLesson(
  draft: Pick<Draft, 'id' | 'lesson'>,
  target: Target,
  embedded: boolean,
): Lesson {
  const lesson = lessonFor(draft.lesson, target);
  return {
    ...lesson,
    id: previewId(draft.id, embedded),
    title: lesson.title || t('untitled'),
    pages: lesson.pages.map((page) => ({
      ...page,
      title: page.title || t('untitled'),
      blocks: page.blocks.map(showable),
    })),
  };
}
