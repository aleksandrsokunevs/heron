import { z } from 'zod';
import { lessonSchema } from './lesson.ts';

export function lessonJsonSchema(): string {
  const schema = z.toJSONSchema(lessonSchema, { io: 'input' });
  return `${JSON.stringify({ title: 'Heron lesson v0', ...schema }, null, 2)}\n`;
}
