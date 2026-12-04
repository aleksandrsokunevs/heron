import { expect, it } from 'vitest';
import type { Source } from './api.ts';
import { decodeText, resolvePath, toDataUri } from './bytes.ts';
import { parseCsv } from './formats/table.ts';
import { countTags, creditOf, filterSources, referenceOf } from './search.ts';

const source = (change: Partial<Source>): Source => ({
  id: 'a',
  kind: 'pdf',
  file: null,
  title: 'Vārsti',
  author: '',
  rightsHolder: '',
  license: '',
  origin: '',
  url: '',
  notes: '',
  tags: [],
  shared: false,
  mine: true,
  owner: '',
  createdAt: '',
  updatedAt: '',
  ...change,
});
const ids = (sources: Source[]) => sources.map(({ id }) => id);

it('finds sources by words, kind and tag, without diacritics', () => {
  const sources = [
    source({ id: '1', notes: 'Shēma **5/2** vārstam', tags: ['pneimatika'] }),
    source({ id: '2', kind: 'image', author: 'Ozola', tags: ['pneimatika', 'ISO 1219'] }),
  ];
  const find = (query: string, kind: Source['kind'] | '' = '', tag = '') =>
    ids(filterSources(sources, { query, kind, tag }));
  expect(find('varst')).toEqual(['1', '2']);
  expect(find('shema 5/2')).toEqual(['1']);
  expect(find('shema ozola')).toEqual([]);
  expect(find('', 'image')).toEqual(['2']);
  expect(find('', '', 'ISO 1219')).toEqual(['2']);
  expect(countTags(sources)).toEqual([
    ['ISO 1219', 1],
    ['pneimatika', 2],
  ]);
});

it('writes a credit and a reference from what is known', () => {
  const full = source({ author: 'A. Ozola', rightsHolder: 'A. Ozola', license: 'CC-BY-4.0' });
  expect(creditOf(full)).toBe('A. Ozola, CC-BY-4.0');
  expect(referenceOf(full)).toBe('A. Ozola. Vārsti. A. Ozola, CC-BY-4.0');
  expect(referenceOf(source({}))).toBe('Vārsti');
});

it('reads CSV files of Latvian Excel and of other programs', () => {
  expect(parseCsv('\uFEFFKp;e\r\n1,5;"a;""b"""\r\n;\r\n')).toEqual([
    ['Kp', 'e'],
    ['1,5', 'a;"b"'],
  ]);
  expect(parseCsv('a,b\n"1\n2",3')).toEqual([
    ['a', 'b'],
    ['1\n2', '3'],
  ]);
});

it('reads text in UTF-8, UTF-16 and the Latvian code page', () => {
  expect(decodeText(new TextEncoder().encode('Vārsts'))).toBe('Vārsts');
  expect(decodeText(new Uint8Array([0x56, 0xe2, 0x72, 0x73, 0x74, 0x73]))).toBe('Vārsts');
  expect(decodeText(new Uint8Array([0xff, 0xfe, 0x01, 0x01]))).toBe('ā');
});

it('handles paths and long data of packed files', () => {
  expect(resolvePath('OEBPS/text/a.xhtml', '../img/b.png#x')).toBe('OEBPS/img/b.png');
  expect(resolvePath('a.opf', './b.xhtml')).toBe('b.xhtml');
  const bytes = new Uint8Array(100_000).fill(65);
  expect(toDataUri(bytes, 'image/png')).toBe(`data:image/png;base64,${btoa('A'.repeat(100_000))}`);
});
