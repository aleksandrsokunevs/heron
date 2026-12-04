import { MODEL_IDS } from '@heron/models';
import type { z } from 'zod';
import { BLOCK_TYPES, lessonSchema, type Lesson } from './lesson.ts';
import { t } from './messages.ts';

export type LessonIssue = { path: string; message: string };
export type ValidationResult = { ok: true; lesson: Lesson } | { ok: false; issues: LessonIssue[] };

const TYPE_NAMES: Record<string, string> = {
  string: t('typeString'),
  number: t('typeNumber'),
  int: t('typeInt'),
  array: t('typeArray'),
  object: t('typeObject'),
};

/** Formats a path the way it is written in code: `pages[1].blocks[0].config.kp`. */
export function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((out, part) => {
    if (typeof part === 'number') return `${out}[${part}]`;
    return out === '' ? String(part) : `${out}.${String(part)}`;
  }, '');
}

function valueAt(root: unknown, path: readonly PropertyKey[]): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      value !== null && typeof value === 'object'
        ? (value as Record<PropertyKey, unknown>)[key]
        : undefined,
    root,
  );
}

const listValues = (values: readonly unknown[]) => values.map((v) => JSON.stringify(v)).join(', ');

const latvianErrors =
  (input: unknown) =>
  (issue: z.core.$ZodIssue): LessonIssue => {
    const path = formatPath(issue.path) || t('root');
    if (issue.code !== 'unrecognized_keys' && issue.path.length > 0) {
      if (valueAt(input, issue.path) === undefined && issue.code !== 'custom') {
        return { path, message: t('missing') };
      }
    }
    switch (issue.code) {
      case 'invalid_type': {
        const type = TYPE_NAMES[issue.expected];
        return { path, message: type ? t('expected', { type }) : t('invalid') };
      }
      case 'invalid_value':
        return {
          path,
          message: t(issue.values.length > 1 ? 'oneOf' : 'exactly', {
            values: listValues(issue.values),
          }),
        };
      case 'invalid_union':
        return {
          path,
          message: t('oneOf', {
            values: listValues(issue.path.at(-1) === 'model' ? MODEL_IDS : BLOCK_TYPES),
          }),
        };
      case 'unrecognized_keys':
        return { path, message: t('unknownKeys', { keys: issue.keys.join(', ') }) };
      default:
        return { path, message: issue.message };
    }
  };

export const describeIssues = (error: z.core.$ZodError, input: unknown): LessonIssue[] =>
  error.issues.map(latvianErrors(input));

export function validateLesson(input: unknown): ValidationResult {
  const result = lessonSchema.safeParse(input);
  if (result.success) return { ok: true, lesson: result.data };
  return { ok: false, issues: describeIssues(result.error, input) };
}
