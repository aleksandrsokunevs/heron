import type { Block, Lesson } from '@heron/schema';
import { imageSources } from './markdown.ts';

/** An image as the lesson names it, with the place where the author can find it. */
export type ImageUse = { src: string; path: string };

const blockImages = (block: Block): { src: string; field: string }[] => {
  if (block.type === 'image') return block.src ? [{ src: block.src, field: 'src' }] : [];
  if (block.type === 'model') {
    return block.model === 'find-error' && block.config.src
      ? [{ src: block.config.src, field: 'config.src' }]
      : [];
  }
  if (!('markdown' in block)) return [];
  return imageSources(block.markdown).map((src) => ({ src, field: 'markdown' }));
};

/** Every image of the lesson; the same one can be used in several places. */
export function imagesOf(lesson: Lesson, shows = (_block: Block): boolean => true): ImageUse[] {
  const { titleSlide } = lesson;
  return [
    ...(titleSlide?.image ? [{ src: titleSlide.image.src, path: 'titleSlide.image.src' }] : []),
    ...lesson.pages.flatMap((page, p) =>
      page.blocks.flatMap((block, b) =>
        shows(block)
          ? blockImages(block).map(({ src, field }) => ({
              src,
              path: `pages[${p}].blocks[${b}].${field}`,
            }))
          : [],
      ),
    ),
  ];
}

/** The same lesson with other addresses of its images. */
export function replaceImages(lesson: Lesson, replace: (src: string) => string): Lesson {
  const inText = (markdown: string) =>
    imageSources(markdown).reduce((text, src) => {
      const next = replace(src);
      return next === src ? text : text.replaceAll(`](${src}`, () => `](${next}`);
    }, markdown);
  const { titleSlide } = lesson;
  return {
    ...lesson,
    ...(titleSlide?.image && {
      titleSlide: {
        ...titleSlide,
        image: { ...titleSlide.image, src: replace(titleSlide.image.src) },
      },
    }),
    pages: lesson.pages.map((page) => ({
      ...page,
      blocks: page.blocks.map((block) => {
        if (block.type === 'image') return { ...block, src: replace(block.src) };
        if (block.type === 'model' && block.model === 'find-error') {
          return { ...block, config: { ...block.config, src: replace(block.config.src) } };
        }
        return 'markdown' in block ? { ...block, markdown: inText(block.markdown) } : block;
      }),
    })),
  };
}
