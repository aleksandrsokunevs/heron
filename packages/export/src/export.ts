import { embedLesson, type Assets } from '@heron/player/embed';
import { imageSources } from '@heron/player/markdown';
import { validateLesson, type Lesson, type LessonIssue } from '@heron/schema';
import katex from 'katex';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { t } from './messages.ts';

/** A problem the author of the lesson can fix; the message is Latvian and complete. */
export class ExportError extends Error {
  readonly issues: LessonIssue[];
  constructor(message: string, issues: LessonIssue[] = []) {
    super([message, ...issues.map((i) => `  ${i.path}: ${i.message}`)].join('\n'));
    this.issues = issues;
  }
}

const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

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

const PLAYER = new URL('../../player/', import.meta.url);

function readPlayer(): { template: string; licences: string } {
  try {
    return {
      template: readFileSync(new URL('dist/index.html', PLAYER), 'utf8'),
      licences: [
        'Heron (https://interoperable-europe.ec.europa.eu/licence/european-union-public-licence-version-12-eupl): EUPL-1.2',
        readFileSync(new URL('dist/licences.md', PLAYER), 'utf8'),
        '## KaTeX fonts (OFL-1.1)',
        'Copyright (c) 2009-2010, Design Science, Inc. (<www.mathjax.org>)\n' +
          'Copyright (c) 2014-2018 Khan Academy (<www.khanacademy.org>),\n' +
          'with Reserved Font Names KaTeX_AMS, KaTeX_Caligraphic, KaTeX_Fraktur, KaTeX_Main, ' +
          'KaTeX_Math, KaTeX_SansSerif, KaTeX_Script, KaTeX_Size1, KaTeX_Size2, KaTeX_Size3, ' +
          'KaTeX_Size4, KaTeX_Typewriter.',
        readFileSync(new URL('licences/OFL-1.1.txt', PLAYER), 'utf8'),
      ].join('\n\n'),
    };
  } catch {
    throw new ExportError(t('noPlayer'));
  }
}

function parseJson(text: string, file: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const position = /at position (\d+)/.exec(reason)?.[1];
    if (position === undefined) throw new ExportError(t('badJson', { file, reason }));
    const before = text.slice(0, Number(position)).split('\n');
    const column = (before.at(-1) ?? '').length + 1;
    throw new ExportError(t('badJsonAt', { file, line: before.length, column }));
  }
}

/** Reads one image as a data URI, or returns a message that explains why it cannot be used. */
function loadImage(src: string, folder: string): { data: string } | { problem: string } {
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) return { problem: t('imageRemote', { src }) };
  const type = IMAGE_TYPES[extname(src).toLowerCase()];
  if (!type) {
    return { problem: t('imageType', { src, types: Object.keys(IMAGE_TYPES).join(', ') }) };
  }
  try {
    const path = realpathSync(resolve(folder, decodeURIComponent(src)));
    // A lesson from someone else must not be able to pick up other files of this computer.
    if (!path.startsWith(realpathSync(folder) + sep))
      return { problem: t('imageOutside', { src }) };
    return { data: `data:${type};base64,${readFileSync(path).toString('base64')}` };
  } catch {
    return { problem: t('imageMissing', { src }) };
  }
}

/** Checks what the schema cannot: formulas must render and images must exist. */
function collectAssets(lesson: Lesson, folder: string): Assets {
  const assets: Assets = {};
  const issues: LessonIssue[] = [];
  lesson.pages.forEach((page, p) => {
    page.blocks.forEach((block, b) => {
      const path = `pages[${p}].blocks[${b}]`;
      if (block.type === 'formula') {
        try {
          katex.renderToString(block.latex, { displayMode: true, throwOnError: true });
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          issues.push({ path: `${path}.latex`, message: t('formula', { reason }) });
        }
      } else if (block.type === 'text' || block.type === 'teacherNote') {
        for (const src of imageSources(block.markdown)) {
          if (src in assets || src.startsWith('data:')) continue;
          const image = loadImage(src, folder);
          if ('data' in image) assets[src] = image.data;
          else issues.push({ path: `${path}.markdown`, message: image.problem });
        }
      }
    });
  });
  if (issues.length > 0) throw new ExportError(t('invalid', { count: issues.length }), issues);
  return assets;
}

/** Turns a lesson file into one self-contained HTML page. */
export function exportLesson(file: string): string {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    throw new ExportError(t('readFailed', { file }));
  }
  const result = validateLesson(parseJson(text.replace(/^\uFEFF/, ''), file));
  if (!result.ok) {
    throw new ExportError(t('invalid', { count: result.issues.length }), result.issues);
  }
  const assets = collectAssets(result.lesson, dirname(resolve(file)));
  const { template, licences } = readPlayer();
  return embedLesson(
    template,
    { lesson: result.lesson, assets },
    {
      head: `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
      body: `<script type="text/plain" id="heron-licences">\n${licences.replace(/<\//g, '< /')}\n</script>`,
    },
  );
}
