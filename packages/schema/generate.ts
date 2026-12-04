import { writeFileSync } from 'node:fs';
import { lessonJsonSchema } from './src/json-schema.ts';

writeFileSync(new URL('./lesson.schema.json', import.meta.url), lessonJsonSchema());
