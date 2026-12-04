// Verifies that every installed dependency has an EUPL-1.2 compatible licence and refreshes
// the generated part of docs/LICENCES.md. Run with --write to update the file.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

type Entry = { name: string; versions: string[] };
type Report = Record<string, Entry[]>;

const ALLOWED = new Set([
  'MIT',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  'ISC',
  'MPL-2.0',
  'LGPL-3.0-or-later',
  'GPL-3.0-or-later',
  'AGPL-3.0-or-later',
  'EUPL-1.2',
]);
// Permissive, but not on the CLAUDE.md list: accepted for tooling that never reaches an export.
// PSF-2.0 is what newer versions of argparse (Python-2.0 before) call the same licence.
const TOOLING_ONLY = new Set(['0BSD', 'BlueOak-1.0.0', 'Python-2.0', 'PSF-2.0', 'CC-BY-4.0']);

// Accepted for fonts only (author's decision, 2026-12-04).
const FONTS_ONLY = 'OFL-1.1';
const isFont = (name: string) => name.startsWith('@fontsource/');

const FILE = new URL('../docs/LICENCES.md', import.meta.url);
const START = '<!-- generated:start -->';
const END = '<!-- generated:end -->';

// Without --recursive pnpm lists the root package only and leaves out what the players and the site use.
const report = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--recursive', '--include-workspace-root', '--json'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  }),
) as Report;

const rejected: string[] = [];
const rows: string[] = [];
for (const licence of Object.keys(report).sort()) {
  const names = [...new Set((report[licence] ?? []).map((p) => p.name))].sort();
  const fonts = licence === FONTS_ONLY && names.every(isFont);
  if (!ALLOWED.has(licence) && !TOOLING_ONLY.has(licence) && !fonts) {
    rejected.push(`${licence}: ${names.join(', ')}`);
  }
  // Platform-specific binaries vary per machine, so they are not listed by name.
  const stable = names.filter((n) => !/(linux|darwin|win32|android|freebsd|wasm32)/.test(n));
  const note = TOOLING_ONLY.has(licence)
    ? ' (tikai izstrādes rīkos)'
    : fonts
      ? ' (tikai fonti)'
      : '';
  rows.push(`| ${licence}${note} | ${stable.join(', ')} |`);
}

if (rejected.length > 0) {
  console.error(`Incompatible or unreviewed licences:\n${rejected.join('\n')}`);
  process.exit(1);
}

const generated = [START, '', '| Licence | Pakotnes |', '|---|---|', ...rows, '', END].join('\n');
const current = readFileSync(FILE, 'utf8');
const updated =
  current.slice(0, current.indexOf(START)) +
  generated +
  current.slice(current.indexOf(END) + END.length);

if (process.argv.includes('--write')) {
  writeFileSync(FILE, updated);
} else if (updated !== current) {
  console.error('docs/LICENCES.md is out of date: run `pnpm check:licences --write`.');
  process.exit(1);
}
console.log('All dependency licences are compatible.');
