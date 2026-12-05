import { checkContent } from '@heron/export/build';
import { MODELS, settingsOf } from '@heron/models';
import { imagesOf } from '@heron/player/images';
import {
  validateLesson,
  type Block,
  type Lesson,
  type LessonIssue,
  type Target,
} from '@heron/schema';
import { t } from './messages.ts';

/** A problem in the author's words, with the page that has to be opened to fix it. */
export type Problem = { page: number | null; text: string };

const FIELDS = {
  title: t('field.title'),
  goal: t('field.goal'),
  date: t('field.date'),
  id: t('field.id'),
  authors: t('field.authors'),
  rightsHolder: t('field.rightsHolder'),
  license: t('field.license'),
  origin: t('field.origin'),
  createdAt: t('field.createdAt'),
  markdown: t('field.markdown'),
  latex: t('field.latex'),
  src: t('field.src'),
  alt: t('field.alt'),
  caption: t('field.caption'),
  credit: t('field.credit'),
  question: t('field.question'),
  options: t('field.options'),
  explanation: t('field.explanation'),
  task: t('field.task'),
  setup: t('field.setup'),
  solution: t('field.solution'),
  expected: t('field.expected'),
  formula: t('calculator.formula'),
  symbol: t('calculator.symbol'),
  unit: t('calculator.unit'),
  sequence: t('sequence.steps'),
  failed: t('sequence.failed'),
  spots: t('findError.spots'),
};

function fieldName(path: string, block: Block | null | undefined): string {
  if (block?.type === 'model') {
    if (path.includes('.config.model')) return t('where.modelFile');
    const variable = /\.variables\[(\d+)\]/.exec(path)?.[1];
    if (variable) return t('where.variable', { number: Number(variable) + 1 });
    const spot = /\.spots\[(\d+)\]/.exec(path)?.[1];
    if (spot) return t('findError.spot', { number: Number(spot) + 1 });
    const { config } = settingsOf(block);
    const params = MODELS[block.model].paramsOf(config);
    const name = /\.(?:config|ranges)\.(\w+)/.exec(path)?.[1] ?? '';
    if (params && Object.hasOwn(params.params, name)) {
      return params.text(name, params.resolve(config)).symbol;
    }
  }
  const name = /([a-zA-Z]+)(?:\[\d+\])?$/.exec(path)?.[1] ?? '';
  return Object.hasOwn(FIELDS, name) ? FIELDS[name as keyof typeof FIELDS] : '';
}

/** Name of a block as the editor shows it. */
export const blockTitle = (block: Block): string => {
  if (block.type !== 'model') return t(`block.${block.type}`);
  // A model of the library is known by the title of its file.
  const title = block.model === 'custom' ? block.config.model['title'] : undefined;
  return typeof title === 'string' && title ? title : MODELS[block.model].title;
};

export function explain({ path, message }: LessonIssue, lesson: Lesson): Problem {
  const [, p, b] = /^pages\[(\d+)\](?:\.blocks\[(\d+)\])?/.exec(path) ?? [];
  const page = p === undefined ? null : Number(p);
  const block = page === null || b === undefined ? null : lesson.pages[page]?.blocks[Number(b)];
  const type = block ? blockTitle(block) : '';
  const field = fieldName(path, block);
  const where = [
    page === null ? t('pages.settings') : t('where.page', { number: page + 1 }),
    type,
    field === type ? '' : field,
  ].filter(Boolean);
  return { page, text: `${where.join(', ')}: ${message}` };
}

/** Everything that has to be fixed before any file can be made. */
export function findProblems(lesson: Lesson): Problem[] {
  const result = validateLesson(lesson);
  const issues = result.ok ? checkContent(result.lesson, []) : result.issues;
  if (result.ok) {
    for (const { src, path } of imagesOf(lesson)) {
      if (!/^(data|source):/.test(src)) issues.push({ path, message: t('image', { src }) });
    }
  }
  return issues.map((issue) => explain(issue, lesson));
}

/** A lesson may be meant for one target only; then just that file can be made. */
export const targetProblem = (lesson: Lesson, target: Target): string | undefined =>
  checkContent(lesson, [target]).find((issue) => issue.path === 'pages')?.message;
