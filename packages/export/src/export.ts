import type { Assets } from '@heron/player/embed';
import { imagesOf } from '@heron/player/images';
import {
  lessonFor,
  validateBrand,
  validateLesson,
  type Brand,
  type Lesson,
  type LessonIssue,
  type Target,
} from '@heron/schema';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import {
  buildHtml,
  checkContent,
  completeTemplate,
  fileName,
  hasSql,
  type Sqlite,
} from './build.ts';
import { t } from './messages.ts';
import { fullSlides } from './slide-size.ts';

/** A problem the author of the lesson can fix; the message is Latvian and complete. */
export class ExportError extends Error {
  constructor(message: string, issues: readonly LessonIssue[] = []) {
    super([message, ...issues.map((i) => `  ${i.path}: ${i.message}`)].join('\n'));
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

const PLAYER = new URL('../../player/', import.meta.url);

/** Player page of one target with everything except the lesson. */
export function readTemplate(target: Target): string {
  const read = (path: string) => readFileSync(new URL(path, PLAYER), 'utf8');
  try {
    const licences = [
      'Heron (https://interoperable-europe.ec.europa.eu/licence/european-union-public-licence-version-12-eupl): EUPL-1.2',
      read(`dist/${target}/licences.md`),
      '## KaTeX fonts (OFL-1.1)',
      'Copyright (c) 2009-2010, Design Science, Inc. (<www.mathjax.org>)\n' +
        'Copyright (c) 2014-2018 Khan Academy (<www.khanacademy.org>),\n' +
        'with Reserved Font Names KaTeX_AMS, KaTeX_Caligraphic, KaTeX_Fraktur, KaTeX_Main, ' +
        'KaTeX_Math, KaTeX_SansSerif, KaTeX_Script, KaTeX_Size1, KaTeX_Size2, KaTeX_Size3, ' +
        'KaTeX_Size4, KaTeX_Typewriter.',
      '## IBM Plex Sans, IBM Plex Mono (OFL-1.1)',
      'Copyright 2017, 2019 IBM Corp. All rights reserved.',
      read('licences/OFL-1.1.txt'),
    ].join('\n\n');
    return completeTemplate(read(`dist/${target}/${target}.html`), licences);
  } catch {
    throw new ExportError(t('noPlayer'));
  }
}

const SQL_JS = new URL('node_modules/sql.js/', PLAYER);

/** sql.js for files with an SQL block. SQLite itself is in the public domain. */
export function readSqlite(): Sqlite {
  const read = (path: string) => readFileSync(new URL(path, SQL_JS));
  return {
    script: read('dist/sql-wasm.js').toString(),
    wasm: read('dist/sql-wasm.wasm').toString('base64'),
    licence: [
      '## sql.js (MIT)',
      read('LICENSE').toString().trim(),
      '## SQLite',
      'SQLite is in the public domain: https://sqlite.org/copyright.html',
    ].join('\n\n'),
  };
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

/** Images of the blocks that the target shows; images of teacher notes stay out of training. */
function collectImages(lesson: Lesson, target: Target, folder: string) {
  const assets: Assets = {};
  const issues: LessonIssue[] = [];
  const shown = new Set(lessonFor(lesson, target).pages.flatMap((p) => p.blocks.map((b) => b.id)));
  const { titleSlide: _slide, ...withoutTitle } = lesson;
  const seen = target === 'presentation' ? lesson : withoutTitle;
  for (const { src, path } of imagesOf(seen, (block) => shown.has(block.id))) {
    if (src in assets || src.startsWith('data:')) continue;
    const image = loadImage(src, folder);
    if ('data' in image) assets[src] = image.data;
    else issues.push({ path, message: image.problem });
  }
  return { assets, issues };
}

function readJson(file: string): unknown {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    throw new ExportError(t('readFailed', { file }));
  }
  return parseJson(text.replace(/^\uFEFF/, ''), file);
}

export function readLesson(file: string): Lesson {
  const result = validateLesson(readJson(file));
  if (result.ok) return result.lesson;
  throw new ExportError(t('invalid', { count: result.issues.length }), result.issues);
}

/** Reads the look of a school, as the site saves it. */
export function readBrand(file: string): Brand {
  const result = validateBrand(readJson(file));
  if (result.ok) return result.brand;
  throw new ExportError(t('invalidBrand', { file }), result.issues);
}

export type ExportedFile = { target: Target; name: string; html: string };

/** Turns a lesson file into one self-contained HTML page per target. */
export function exportLesson(
  file: string,
  targets: readonly Target[],
  brand: Brand | null = null,
): { files: ExportedFile[]; warnings: string[] } {
  const lesson = readLesson(file);
  const images = targets.map((target) => collectImages(lesson, target, dirname(resolve(file))));
  const found = [...checkContent(lesson, targets), ...images.flatMap((i) => i.issues)];
  // The same image can be missing in both targets; the author needs to hear it once.
  const issues = [...new Map(found.map((i) => [`${i.path}: ${i.message}`, i])).values()];
  if (issues.length > 0) throw new ExportError(t('invalid', { count: issues.length }), issues);

  const sqlite = hasSql(lesson) ? readSqlite() : undefined;
  const files = targets.map((target, index) => ({
    target,
    name: fileName(lesson.id, target),
    html: buildHtml(readTemplate(target), lesson, target, {
      assets: images[index]?.assets,
      brand,
      sqlite,
    }),
  }));
  const warnings = targets.includes('presentation')
    ? fullSlides(lesson).map((slide) => t('slideTooFull', slide))
    : [];
  return { files, warnings };
}
