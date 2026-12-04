#!/usr/bin/env node
import { TARGETS, type Target } from '@heron/schema';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { ExportError, exportLesson, readBrand } from './export.ts';
import { t } from './messages.ts';

type Arguments = {
  input: string;
  targets: readonly Target[];
  output: string | undefined;
  brand: string | undefined;
};

function readArguments(): Arguments {
  const parsed = (() => {
    try {
      return parseArgs({
        allowPositionals: true,
        options: {
          output: { type: 'string', short: 'o' },
          brand: { type: 'string' },
          target: { type: 'string', default: 'all' },
        },
      });
    } catch {
      throw new ExportError(t('usage'));
    }
  })();
  const [command, input, ...rest] = parsed.positionals;
  if (command !== 'export' || !input || rest.length > 0) throw new ExportError(t('usage'));
  const { brand, output, target } = parsed.values;
  if (target === 'all') {
    // Two files do not fit in one name; older instructions used to give a file here.
    if (output?.endsWith('.html')) throw new ExportError(t('folderNeeded', { output }));
    return { input, targets: TARGETS, output, brand };
  }
  const single = TARGETS.find((name) => name === target);
  if (!single) throw new ExportError(t('usage'));
  return { input, targets: [single], output, brand };
}

try {
  const { input, targets, output, brand } = readArguments();
  const { files, warnings } = exportLesson(input, targets, brand ? readBrand(brand) : null);
  for (const { name, html } of files) {
    const path = files.length > 1 ? join(output ?? '.', name) : (output ?? name);
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, html);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ExportError(t('writeFailed', { file: path, reason }));
    }
    const bytes = Buffer.byteLength(html);
    console.log(t('done', { file: path, size: Math.round(bytes / 1000) }));
    if (bytes > 1_000_000) console.warn(t('large', { file: path }));
  }
  for (const warning of warnings) console.warn(warning);
} catch (error) {
  if (!(error instanceof ExportError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
