// The full check of a model file, with the schema; for the site, the server and lessons.
import { cached, checkFile, type ModelCheck, type Problem } from './engine.ts';
import { modelFileSchema, type ModelFile } from './format.ts';

export * from './engine.ts';

/** The file with its defaults, or what is wrong with its form. */
export function readModelFile(
  input: unknown,
): { file: ModelFile; problems: [] } | { file: null; problems: Problem[] } {
  const parsed = modelFileSchema.safeParse(input);
  if (parsed.success) return { file: parsed.data, problems: [] };
  return {
    file: null,
    problems: parsed.error.issues.map(({ path, message }) => ({
      path: path.map((p) => (typeof p === 'symbol' ? String(p) : p)),
      message,
    })),
  };
}

/** Reads, checks and tests a model file. */
export const checkModelFile: (input: unknown) => ModelCheck = cached((input) => {
  const read = readModelFile(input);
  return read.file ? checkFile(read.file) : { ok: false, file: null, problems: read.problems };
});
