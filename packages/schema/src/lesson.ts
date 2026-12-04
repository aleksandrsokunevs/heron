import {
  pidConfigSchema,
  pidParamSchema,
  pidRangesSchema,
  valuesOutsideRanges,
} from '@heron/models/pid/schema';
import { z } from 'zod';
import { t } from './messages.ts';
import { TARGETS, TITLE_SLIDE_ID } from './targets.ts';

/** Page ids that would clash with the presenter window and the opening slide. */
export const RESERVED_PAGE_IDS: readonly string[] = ['presenter', TITLE_SLIDE_ID];

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, t('id'));
const text = z.string().trim().min(1, t('empty'));

/** Default: every target. */
const visibleIn = z.array(z.enum(TARGETS)).min(1, t('visibleIn')).optional();

const textBlock = z.strictObject({ id, visibleIn, type: z.literal('text'), markdown: text });
const formulaBlock = z.strictObject({ id, visibleIn, type: z.literal('formula'), latex: text });
const teacherNoteBlock = z.strictObject({
  id,
  visibleIn,
  type: z.literal('teacherNote'),
  markdown: text,
});

const imageBlock = z.strictObject({
  id,
  visibleIn,
  type: z.literal('image'),
  /** A file next to the lesson, a data URI, or `source:<id>` while the lesson is in the editor. */
  src: text,
  /** For those who cannot see the image. */
  alt: text,
  caption: text.optional(),
  /** Author, licence and origin of the image, if they differ from the lesson. */
  credit: text.optional(),
});

const modelBlock = z
  .strictObject({
    id,
    visibleIn,
    type: z.literal('model'),
    model: z.literal('pid-step'),
    version: z.literal(1),
    config: pidConfigSchema,
    locked: z.array(pidParamSchema).optional(),
    /** Narrower slider limits for this lesson. */
    ranges: pidRangesSchema.optional(),
  })
  .superRefine((block, ctx) => {
    for (const { name, message } of valuesOutsideRanges(block.config, block.ranges ?? {})) {
      ctx.addIssue({ code: 'custom', path: ['ranges', name], message });
    }
  });

const quizBlock = z
  .strictObject({
    id,
    visibleIn,
    type: z.literal('quiz'),
    question: text,
    options: z.array(text).min(2, t('options')),
    /** Zero-based index into `options`. */
    correct: z.int().min(0, t('correctMin')),
    explanation: text,
  })
  .superRefine((quiz, ctx) => {
    if (quiz.correct >= quiz.options.length) {
      const message = t('correct', { max: quiz.options.length - 1 });
      ctx.addIssue({ code: 'custom', path: ['correct'], message });
    }
  });

export const BLOCK_TYPES = [
  'text',
  'image',
  'formula',
  'model',
  'quiz',
  'teacherNote',
] as const satisfies readonly Block['type'][];

export const blockSchema = z.discriminatedUnion('type', [
  textBlock,
  formulaBlock,
  imageBlock,
  modelBlock,
  quizBlock,
  teacherNoteBlock,
]);

/** How a page is divided on its slide. Default: one column, or the text beside a model. */
export const PAGE_LAYOUTS = ['columns', 'image-left', 'image-right'] as const;
export type PageLayout = (typeof PAGE_LAYOUTS)[number];

export const TITLE_LAYOUTS = ['dark', 'light', 'picture'] as const;
export type TitleLayout = (typeof TITLE_LAYOUTS)[number];

export const pageSchema = z.strictObject({
  id: id.refine((value) => !RESERVED_PAGE_IDS.includes(value), t('reserved')),
  title: text,
  visibleIn,
  layout: z.enum(PAGE_LAYOUTS).optional(),
  blocks: z.array(blockSchema).min(1, t('blocks')),
});

export const metaSchema = z.strictObject({
  authors: z.array(text).min(1, t('authors')),
  rightsHolder: text,
  license: text,
  origin: text.optional(),
  createdAt: z.iso.date(t('date')),
});

/** The opening slide. Title, goal and date come from the lesson itself. */
const titleSlideSchema = z.strictObject({
  layout: z.enum(TITLE_LAYOUTS),
  /** For the layout `picture`. */
  image: z
    .strictObject({ src: text, alt: z.string().optional(), credit: text.optional() })
    .optional(),
});

export const lessonSchema = z
  .strictObject({
    $schema: z.string().optional(),
    schemaVersion: z.literal(0),
    id,
    title: text,
    /** What the learner will be able to do; every line is one goal. */
    goal: text.optional(),
    /** When the lesson is held, unlike `meta.createdAt`. */
    date: z.iso.date(t('date')).optional(),
    titleSlide: titleSlideSchema.optional(),
    language: z.literal('lv'),
    meta: metaSchema,
    pages: z.array(pageSchema).min(1, t('pages')),
  })
  .superRefine((lesson, ctx) => {
    const pageIds = new Set<string>();
    const blockIds = new Set<string>();
    const check = (seen: Set<string>, value: string, path: (string | number)[]) => {
      if (seen.has(value)) {
        ctx.addIssue({ code: 'custom', path, message: t('duplicate', { id: value }) });
      }
      seen.add(value);
    };
    lesson.pages.forEach((page, p) => {
      check(pageIds, page.id, ['pages', p, 'id']);
      page.blocks.forEach((block, b) => {
        check(blockIds, block.id, ['pages', p, 'blocks', b, 'id']);
      });
    });
  });

export type Lesson = z.infer<typeof lessonSchema>;
export type LessonMeta = z.infer<typeof metaSchema>;
export type Page = z.infer<typeof pageSchema>;
export type Block = z.infer<typeof blockSchema>;
export type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>;
