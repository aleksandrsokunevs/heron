// Changes to a lesson as pure functions; the editor keeps the old versions for undo.
import { MODELS, type ModelId } from '@heron/models';
import {
  BLOCK_TYPES,
  lessonSchema,
  RESERVED_PAGE_IDS,
  type Block,
  type Lesson,
  type Page,
  type Target,
} from '@heron/schema';
import { t } from './messages.ts';

export type BlockType = Block['type'];
export { BLOCK_TYPES };

/** Text as an id and file name: "Ievads PID regulēšanā" → "ievads-pid-regulesana". */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Sets an optional field, or leaves it out when there is no value. */
export function withField<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined,
): T {
  const { [key]: _previous, ...rest } = target;
  return (value === undefined ? rest : { ...rest, [key]: value }) as T;
}

export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const result = [...list];
  if (to < 0 || to >= list.length) return result;
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}

function freeId(prefix: string, used: ReadonlySet<string>): string {
  for (let number = used.size + 1; ; number++) {
    const id = `${prefix}-${number}`;
    if (!used.has(id)) return id;
  }
}

const pageIds = (lesson: Lesson) =>
  new Set([...RESERVED_PAGE_IDS, ...lesson.pages.map((p) => p.id)]);
const blockIds = (lesson: Lesson) =>
  new Set(lesson.pages.flatMap((page) => page.blocks.map((block) => block.id)));

/** Formula, question and note start empty; the rest can be shown at once. */
function newBlock(type: BlockType, id: string, model: ModelId = 'pid-step', file?: unknown): Block {
  switch (type) {
    case 'text':
    case 'teacherNote':
      return { id, type, markdown: '' };
    case 'formula':
      return { id, type, latex: '' };
    case 'image':
      return { id, type, src: '', alt: '' };
    case 'model':
      // Each definition brings settings that fit its own model.
      // A model of the library brings its file, which the lesson keeps as its own copy.
      if (model === 'custom' && file) {
        return { id, type, model, version: 1, config: { model: structuredClone(file) } } as Block;
      }
      return { id, type, model, version: 1, ...structuredClone(MODELS[model].preset) } as Block;
    case 'quiz':
      return { id, type, question: '', options: ['', ''], correct: 0, explanation: '' };
    case 'sql':
      // A small database that works at once; the author changes it to their own.
      return {
        id,
        type,
        task: t('sql.sampleTask'),
        setup: t('sql.sampleSetup'),
        query: t('sql.sampleQuery'),
        solution: t('sql.sampleSolution'),
      };
    case 'code':
      return {
        id,
        type,
        language: 'javascript',
        task: t('code.sampleTask'),
        code: t('code.sampleCode'),
        expected: t('code.sampleExpected'),
      };
  }
}

export function newLesson(author: string, today: string): Lesson {
  const title = t('new.title');
  const lesson: Lesson = {
    schemaVersion: 0,
    id: slugify(title),
    title,
    date: today,
    titleSlide: { layout: 'dark' },
    language: 'lv',
    meta: { authors: [author], rightsHolder: author, license: 'CC-BY-SA-4.0', createdAt: today },
    pages: [],
  };
  return addPage(lesson, 0);
}

export function addPage(lesson: Lesson, index: number): Lesson {
  const page: Page = {
    id: freeId('lapa', pageIds(lesson)),
    title: t('new.page'),
    blocks: [newBlock('text', freeId('bloks', blockIds(lesson)))],
  };
  return { ...lesson, pages: lesson.pages.toSpliced(index, 0, page) };
}

export function duplicatePage(lesson: Lesson, index: number): Lesson {
  const original = lesson.pages[index];
  if (!original) return lesson;
  const used = blockIds(lesson);
  const blocks = original.blocks.map((block) => {
    const id = freeId('bloks', used);
    used.add(id);
    return { ...block, id };
  });
  const page = { ...original, id: freeId('lapa', pageIds(lesson)), blocks };
  return { ...lesson, pages: lesson.pages.toSpliced(index + 1, 0, page) };
}

export const removePage = (lesson: Lesson, index: number): Lesson => ({
  ...lesson,
  pages: lesson.pages.toSpliced(index, 1),
});

export const updatePage = (
  lesson: Lesson,
  index: number,
  change: (page: Page) => Page,
): Lesson => ({
  ...lesson,
  pages: lesson.pages.map((page, i) => (i === index ? change(page) : page)),
});

/** Adds a block at `at` in the page, or at its end. */
export const addBlock = (
  lesson: Lesson,
  page: number,
  type: BlockType,
  model?: ModelId,
  file?: unknown,
  at?: number,
): Lesson =>
  updatePage(lesson, page, (p) => {
    const block = newBlock(type, freeId('bloks', blockIds(lesson)), model, file);
    const blocks = [...p.blocks];
    blocks.splice(at ?? blocks.length, 0, block);
    return { ...p, blocks };
  });

/** The file name follows the title until the author chooses another one. */
export function rename(lesson: Lesson, title: string): Lesson {
  const follows = lesson.id === slugify(lesson.title) || lesson.id === '';
  return { ...lesson, title, ...(follows && { id: slugify(title) }) };
}

export type Visibility = 'both' | Target;

export const visibilityOf = ({ visibleIn }: { visibleIn?: Target[] | undefined }): Visibility =>
  (visibleIn?.length === 1 && visibleIn[0]) || 'both';

export const setVisibility = <T extends Page | Block>(item: T, value: Visibility): T =>
  withField(item, 'visibleIn', value === 'both' ? undefined : [value]);

/** Problems that the form can show and the author can fix there. */
const FIXABLE = new Set(['too_small', 'too_big', 'invalid_format', 'custom']);

/** True for a lesson, and for an unfinished one that still has the right structure. */
export function isEditable(data: unknown): data is Lesson {
  const result = lessonSchema.safeParse(data);
  if (result.success) return true;
  if (result.error.issues.some((issue) => !FIXABLE.has(issue.code))) return false;
  const lesson = data as Lesson;
  const blocks = lesson.pages.reduce((sum, page) => sum + page.blocks.length, 0);
  return (
    lesson.pages.length > 0 &&
    new Set(lesson.pages.map((page) => page.id)).size === lesson.pages.length &&
    blockIds(lesson).size === blocks
  );
}
