import type { ModelId } from '@heron/models';
import { checkModel, modelFields } from '@heron/models/schema';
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

/** Each model has its own fields besides the ones that all blocks with a model share. */
const modelBlock = <M extends ModelId, F extends z.ZodRawShape>(model: M, fields: F) =>
  z
    .strictObject({
      id,
      visibleIn,
      type: z.literal('model'),
      model: z.literal(model),
      version: z.literal(1),
      ...fields,
    })
    .superRefine((block, ctx) => {
      for (const { path, message } of checkModel(model, block as never)) {
        ctx.addIssue({ code: 'custom', path, message });
      }
    });

const modelBlocks = z.discriminatedUnion('model', [
  modelBlock('pid-step', modelFields['pid-step']),
  modelBlock('on-off', modelFields['on-off']),
  modelBlock('cylinder', modelFields.cylinder),
  modelBlock('sequence', modelFields.sequence),
  modelBlock('resistors', modelFields.resistors),
  modelBlock('rc-rl', modelFields['rc-rl']),
  modelBlock('calculator', modelFields.calculator),
  modelBlock('find-error', modelFields['find-error']),
  modelBlock('cidr', modelFields.cidr),
  modelBlock('osi', modelFields.osi),
  modelBlock('custom', modelFields.custom),
]);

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

/** A query in a prepared SQLite database; the result is compared with that of the solution. */
const sqlBlock = z.strictObject({
  id,
  visibleIn,
  type: z.literal('sql'),
  /** What to find out, in Markdown. */
  task: text,
  /** Statements that create and fill the database; every query starts from them. */
  setup: text,
  /** What the field of the query holds at the start. */
  query: z.string().optional(),
  /** A query whose result is the right one; without it the result is not checked. */
  solution: text.optional(),
});

/** A short program; its output is compared with the expected one. */
const codeBlock = z.strictObject({
  id,
  visibleIn,
  type: z.literal('code'),
  /** Only JavaScript for now: Python would not fit into one offline file. */
  language: z.literal('javascript'),
  /** What the program has to do, in Markdown. */
  task: text,
  /** What the field of the program holds at the start. */
  code: z.string().optional(),
  /** What the program has to print with console.log; without it the output is not checked. */
  expected: text.optional(),
});

export const BLOCK_TYPES = [
  'text',
  'image',
  'formula',
  'model',
  'quiz',
  'sql',
  'code',
  'teacherNote',
] as const satisfies readonly Block['type'][];

export const blockSchema = z.discriminatedUnion('type', [
  textBlock,
  formulaBlock,
  imageBlock,
  modelBlocks,
  quizBlock,
  sqlBlock,
  codeBlock,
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
