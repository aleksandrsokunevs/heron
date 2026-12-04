// Safe for the browser: the editor builds files with the same code as the command line.
import { embedLesson, type Assets } from '@heron/player/embed';
import { lessonFor, type Lesson, type LessonIssue, type Target } from '@heron/schema';
import katex from 'katex';
import { t } from './messages.ts';

export const fileName = (lessonId: string, target: Target) =>
  target === 'training' ? `${lessonId}.html` : `${lessonId}-prezentacija.html`;

// The browser itself refuses any request, whatever ends up in the lesson content.
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  'font-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const HEAD = '<!--heron:head-->';
const LESSON = '<!--heron:lesson-->';

/** Adds what is the same for every lesson: the security policy and the licence texts. */
export function completeTemplate(player: string, licences: string): string {
  const policy = `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`;
  const texts = `<script type="text/plain" id="heron-licences">\n${licences.replace(/<\//g, '< /')}\n</script>`;
  return player
    .replace(HEAD, () => `${policy}\n${HEAD}`)
    .replace(LESSON, () => `${LESSON}\n${texts}`);
}

/** The finished page of one target. Content of the other target is not in the result at all. */
export function buildHtml(
  template: string,
  lesson: Lesson,
  target: Target,
  assets: Assets = {},
): string {
  return embedLesson(template, { lesson: lessonFor(lesson, target), assets });
}

/** Problems that the schema cannot see, with paths into the whole lesson. */
export function checkContent(lesson: Lesson, targets: readonly Target[]): LessonIssue[] {
  const issues: LessonIssue[] = [];
  for (const target of targets) {
    if (lessonFor(lesson, target).pages.length === 0) {
      issues.push({ path: 'pages', message: t(`empty.${target}`) });
    }
  }
  lesson.pages.forEach((page, p) => {
    page.blocks.forEach((block, b) => {
      if (block.type !== 'formula') return;
      try {
        katex.renderToString(block.latex, { displayMode: true, throwOnError: true });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        issues.push({ path: `pages[${p}].blocks[${b}].latex`, message: t('formula', { reason }) });
      }
    });
  });
  return issues;
}
