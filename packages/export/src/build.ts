// Safe for the browser: the editor builds files with the same code as the command line.
import { embedBrand, embedLesson, type Assets } from '@heron/player/embed';
import { inlineFormulas } from '@heron/player/markdown';
import { SQLITE_ELEMENT_ID } from '@heron/player/sql';
import { lessonFor, type Brand, type Lesson, type LessonIssue, type Target } from '@heron/schema';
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
const LICENCES = 'id="heron-licences">\n';

/** The engine of the SQL block: the script of sql.js, its WASM in base64 and the licence texts. */
export type Sqlite = { script: string; wasm: string; licence: string };

const hasBlock = (lesson: Lesson, type: string): boolean =>
  lesson.pages.some((page) => page.blocks.some((block) => block.type === type));
export const hasSql = (lesson: Lesson): boolean => hasBlock(lesson, 'sql');

/** The program of a code block runs as a worker made from its own text, never with eval. */
const allowWorkers = (html: string) =>
  html.replace("form-action 'none'", () => "form-action 'none'; worker-src blob:");

/** Only files with an SQL block carry SQLite, and only they may compile WebAssembly. */
function embedSqlite(html: string, { script, wasm, licence }: Sqlite): string {
  if (/<\/script/i.test(script)) throw new Error('The script of sql.js cannot be embedded');
  const scripts = `<script>${script}</script>\n<script type="application/octet-stream" id="${SQLITE_ELEMENT_ID}">${wasm}</script>`;
  return html
    .replace("script-src 'unsafe-inline'", () => "script-src 'unsafe-inline' 'wasm-unsafe-eval'")
    .replace(HEAD, () => `${scripts}\n${HEAD}`)
    .replace(LICENCES, () => `${LICENCES}${licence.replace(/<\//g, '< /')}\n\n`);
}
const LESSON = '<!--heron:lesson-->';

// Inside the file, so that browsers do not look for /favicon.ico when it is on a web server.
const ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1F2A37"/><circle cx="32" cy="28" r="12" fill="#C8893B"/><path d="M32 16v-3l4.5-4.5M32 40v3l-4.5 4.5" fill="none" stroke="#F3EFE6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="28" r="2.8" fill="#F3EFE6"/><circle cx="47" cy="28" r="2.8" fill="#F3EFE6"/><path d="M17 31v16M47 31v16" fill="none" stroke="#F3EFE6" stroke-width="3.5" stroke-linecap="round"/><rect x="12" y="48" width="40" height="5" rx="2" fill="#F3EFE6"/></svg>',
)}`;

/** Adds what is the same for every lesson: the security policy, the icon and the licence texts. */
export function completeTemplate(player: string, licences: string): string {
  const policy = `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`;
  const texts = `<script type="text/plain" id="heron-licences">\n${licences.replace(/<\//g, '< /')}\n</script>`;
  return player
    .replace(HEAD, () => `${policy}\n<link rel="icon" href="${ICON}" />\n${HEAD}`)
    .replace(LESSON, () => `${LESSON}\n${texts}`);
}

/** Formula fonts that only these commands use; together they are an eighth of the file. */
const RARE_FONTS: readonly [family: string, commands: RegExp][] = [
  ['KaTeX_Caligraphic', /\\(math)?cal\b/],
  ['KaTeX_Fraktur', /\\(math)?frak\b/],
  ['KaTeX_SansSerif', /\\(mathsf|textsf|sf)/],
  ['KaTeX_Script', /\\mathscr\b/],
  ['KaTeX_Typewriter', /\\(mathtt|texttt|tt|verb)\b/],
];

/** Leaves out the fonts that no formula of the lesson can need. */
function withoutRareFonts(template: string, lesson: Lesson): string {
  const text = JSON.stringify(lesson);
  // Mathematical letters typed as such, for example ℒ as 𝓛, choose these fonts by themselves.
  if (/[\u{1d400}-\u{1d7ff}]/u.test(text)) return template;
  return RARE_FONTS.filter(([, commands]) => !commands.test(text)).reduce(
    (html, [family]) =>
      html.replace(
        new RegExp(`@font-face ?\\{[^{}]*font-family: ?"?${family}\\b[^{}]*\\}`, 'g'),
        '',
      ),
    template,
  );
}

/** The finished page of one target. Content of the other target is not in the result at all. */
export function buildHtml(
  template: string,
  lesson: Lesson,
  target: Target,
  {
    assets = {},
    brand = null,
    sqlite,
  }: { assets?: Assets | undefined; brand?: Brand | null; sqlite?: Sqlite | undefined } = {},
): string {
  const seen = lessonFor(lesson, target);
  let page = withoutRareFonts(template, seen);
  if (hasSql(seen)) {
    if (!sqlite) throw new Error('A lesson with an SQL block needs SQLite');
    page = embedSqlite(page, sqlite);
  }
  if (hasBlock(seen, 'code')) page = allowWorkers(page);
  const html = embedLesson(page, { lesson: seen, assets });
  return brand ? embedBrand(html, brand) : html;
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
      const path = `pages[${p}].blocks[${b}]`;
      const check = (field: string, latex: string) => {
        try {
          katex.renderToString(latex, { displayMode: true, throwOnError: true });
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          issues.push({ path: `${path}.${field}`, message: t('formula', { reason }) });
        }
      };
      if (block.type === 'formula') check('latex', block.latex);
      if ('markdown' in block) {
        for (const latex of inlineFormulas(block.markdown)) check('markdown', latex);
      }
    });
  });
  return issues;
}
