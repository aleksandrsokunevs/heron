#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { ExportError, exportLesson } from './export.ts';
import { t } from './messages.ts';

function readArguments(): { input: string; output: string } {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { output: { type: 'string', short: 'o' } },
    });
    const [command, input, ...rest] = positionals;
    if (command === 'export' && input && rest.length === 0) {
      return { input, output: values.output ?? `${basename(input, '.json')}.html` };
    }
  } catch {
    // Unknown option: falls through to the usage text.
  }
  throw new ExportError(t('usage'));
}

try {
  const { input, output } = readArguments();
  const html = exportLesson(input);
  try {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, html);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ExportError(t('writeFailed', { file: output, reason }));
  }
  const bytes = Buffer.byteLength(html);
  console.log(t('done', { file: output, size: Math.round(bytes / 1000) }));
  if (bytes > 1_000_000) console.warn(t('large'));
} catch (error) {
  if (!(error instanceof ExportError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
