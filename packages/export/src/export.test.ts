import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { exportLesson } from './export.ts';

// Only failures are tested here, because they do not need a built player.
// The exported page itself is covered by the Playwright tests.
const root = mkdtempSync(join(tmpdir(), 'heron-'));
const folder = join(root, 'lesson');
mkdirSync(folder);
writeFileSync(join(root, 'secret.png'), 'x');
afterAll(() => rmSync(root, { recursive: true }));

function exportBlock(block: object): () => unknown {
  const file = join(folder, 'lesson.json');
  const meta = { authors: ['A'], rightsHolder: 'A', license: 'CC0-1.0', createdAt: '2026-12-04' };
  const pages = [{ id: 'p', title: 'P', blocks: [{ id: 'b', ...block }] }];
  const lesson = { schemaVersion: 0, id: 'l', title: 'L', language: 'lv', meta, pages };
  writeFileSync(file, JSON.stringify(lesson));
  return () => exportLesson(file, ['training', 'presentation']);
}
const text = (markdown: string) => exportBlock({ type: 'text', markdown });

describe('exportLesson errors', () => {
  it('names the path of an invalid value', () => {
    const model = { type: 'model', model: 'pid-step', version: 1, config: { kp: 99 } };
    expect(exportBlock(model)).toThrow('pages[0].blocks[0].config.kp: jābūt 0–50');
  });

  it('names the path of a broken formula', () => {
    expect(exportBlock({ type: 'formula', latex: '\\frac{1' })).toThrow(
      'pages[0].blocks[0].latex: formulu nevar attēlot',
    );
  });

  it('refuses images that would not work offline or are outside the lesson folder', () => {
    expect(text('![](https://example.com/a.png)')).toThrow('ir internetā');
    expect(text('![](//example.com/a.png)')).toThrow('ir internetā');
    expect(text('![](../secret.png)')).toThrow('jāatrodas nodarbības faila mapē');
    expect(text('![](a.bmp)')).toThrow('formāts nav atbalstīts');
    expect(text('![](nav.png)')).toThrow(
      'pages[0].blocks[0].markdown: attēls "nav.png" nav atrasts',
    );
  });

  it('needs at least one page for every target', () => {
    expect(exportBlock({ type: 'teacherNote', markdown: 'x' })).toThrow(
      'pages: mācību failam nepaliek neviena lapa',
    );
  });

  it('points to the place of a JSON syntax error', () => {
    const file = join(folder, 'bad.json');
    writeFileSync(file, '{\n  "id": x\n}');
    expect(() => exportLesson(file, ['training'])).toThrow(/nav derīgs JSON/);
    writeFileSync(file, '{\n  "id": 1,\n}');
    expect(() => exportLesson(file, ['training'])).toThrow(/3\. rindā, 1\. zīmē/);
  });

  it('reports a missing file', () => {
    expect(() => exportLesson(join(folder, 'nav.json'), ['training'])).toThrow(
      'Nevar nolasīt failu',
    );
  });
});
