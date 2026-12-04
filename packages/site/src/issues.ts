import { checkContent } from '@heron/export/build';
import { PARAM_TEXT } from '@heron/models/pid/messages';
import { imageSources } from '@heron/player/markdown';
import { validateLesson, type Lesson, type LessonIssue, type Target } from '@heron/schema';
import { t } from './messages.ts';

/** A problem in the author's words, with the page that has to be opened to fix it. */
export type Problem = { page: number | null; text: string };

const FIELDS = {
  title: t('field.title'),
  id: t('field.id'),
  authors: t('field.authors'),
  rightsHolder: t('field.rightsHolder'),
  license: t('field.license'),
  origin: t('field.origin'),
  createdAt: t('field.createdAt'),
  markdown: t('field.markdown'),
  latex: t('field.latex'),
  question: t('field.question'),
  options: t('field.options'),
  explanation: t('field.explanation'),
};

function fieldName(path: string): string {
  const parameter = /(?:config|ranges)\.(\w+)/.exec(path)?.[1];
  if (parameter && parameter in PARAM_TEXT) {
    return PARAM_TEXT[parameter as keyof typeof PARAM_TEXT].symbol;
  }
  const name = /([a-zA-Z]+)(?:\[\d+\])?$/.exec(path)?.[1] ?? '';
  return name in FIELDS ? FIELDS[name as keyof typeof FIELDS] : '';
}

export function explain({ path, message }: LessonIssue, lesson: Lesson): Problem {
  const [, p, b] = /^pages\[(\d+)\](?:\.blocks\[(\d+)\])?/.exec(path) ?? [];
  const page = p === undefined ? null : Number(p);
  const block = page === null || b === undefined ? null : lesson.pages[page]?.blocks[Number(b)];
  const type = block ? t(`block.${block.type}`) : '';
  const field = fieldName(path);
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
    lesson.pages.forEach((page, p) =>
      page.blocks.forEach((block, b) => {
        if (!('markdown' in block)) return;
        for (const src of imageSources(block.markdown)) {
          if (src.startsWith('data:')) continue;
          issues.push({ path: `pages[${p}].blocks[${b}].markdown`, message: t('image', { src }) });
        }
      }),
    );
  }
  return issues.map((issue) => explain(issue, lesson));
}

/** A lesson may be meant for one target only; then just that file can be made. */
export const targetProblem = (lesson: Lesson, target: Target): string | undefined =>
  checkContent(lesson, [target]).find((issue) => issue.path === 'pages')?.message;
