import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lessonJsonSchema } from './json-schema.ts';
import { validateLesson } from './validate.ts';
import { MODELS } from '@heron/models';

// Loosely typed on purpose: every test breaks the document in a different way.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lesson(): any {
  return {
    schemaVersion: 0,
    id: 'tests',
    title: 'Tests',
    language: 'lv',
    meta: {
      authors: ['Autors'],
      rightsHolder: 'Autors',
      license: 'CC-BY-SA-4.0',
      createdAt: '2026-12-04',
    },
    pages: [
      {
        id: 'ievads',
        title: 'Ievads',
        blocks: [{ id: 'teksts', type: 'text', markdown: 'Sveiki' }],
      },
      {
        id: 'modelis',
        title: 'Modelis',
        blocks: [
          {
            id: 'pid',
            type: 'model',
            model: 'pid-step',
            version: 1,
            config: { kp: 2 },
            locked: ['ki'],
          },
          {
            id: 'jautajums',
            type: 'quiz',
            question: 'Kas?',
            options: ['A', 'B'],
            correct: 1,
            explanation: 'Tāpēc.',
          },
          { id: 'formula', type: 'formula', latex: 'e = mc^2' },
          { id: 'piezime', type: 'teacherNote', markdown: 'Piezīme' },
        ],
      },
    ],
  };
}

function issuesOf(change: (l: ReturnType<typeof lesson>) => void): string[] {
  const input = lesson();
  change(input);
  const result = validateLesson(input);
  return result.ok ? [] : result.issues.map((i) => `${i.path}: ${i.message}`);
}

describe('validateLesson', () => {
  it('accepts a lesson with every block type', () => {
    expect(validateLesson(lesson())).toMatchObject({ ok: true });
  });

  it.each<[string, (l: ReturnType<typeof lesson>) => void, string]>([
    [
      'range',
      (l) => (l.pages[1].blocks[0].config.kp = 51),
      'pages[1].blocks[0].config.kp: jābūt 0–50',
    ],
    [
      'wrong type',
      (l) => (l.pages[1].blocks[0].config.kp = '2'),
      'pages[1].blocks[0].config.kp: jābūt skaitlim',
    ],
    [
      'unknown parameter',
      (l) => (l.pages[1].blocks[0].config.kpp = 2),
      'pages[1].blocks[0].config: nezināms lauks: kpp',
    ],
    [
      'equal limits',
      (l) => Object.assign(l.pages[1].blocks[0].config, { uMin: 0, uMax: 0 }),
      'pages[1].blocks[0].config.uMax: uMin jābūt mazākam par uMax',
    ],
    [
      'missing field',
      (l) => delete l.meta.rightsHolder,
      'meta.rightsHolder: trūkst obligātā lauka',
    ],
    [
      'missing block type',
      (l) => delete l.pages[0].blocks[0].type,
      'pages[0].blocks[0].type: trūkst obligātā lauka',
    ],
    [
      'unknown block type',
      (l) => (l.pages[0].blocks[0].type = 'video'),
      'pages[0].blocks[0].type: jābūt vienam no: "text", "image", "formula", "model", "quiz", "sql", "code", "teacherNote"',
    ],
    ['schema version', (l) => (l.schemaVersion = 1), 'schemaVersion: jābūt 0'],
    [
      'duplicate block id',
      (l) => (l.pages[1].blocks[0].id = 'teksts'),
      'pages[1].blocks[0].id: id "teksts" jau ir izmantots, tam jābūt unikālam',
    ],
    [
      'duplicate page id',
      (l) => (l.pages[1].id = 'ievads'),
      'pages[1].id: id "ievads" jau ir izmantots, tam jābūt unikālam',
    ],
    [
      'reserved page id',
      (l) => (l.pages[0].id = 'presenter'),
      'pages[0].id: šis ir rezervēts vārds, izvēlies citu',
    ],
    [
      'quiz answer',
      (l) => (l.pages[1].blocks[1].correct = 2),
      'pages[1].blocks[1].correct: nav tāda atbildes varianta; numurus skaita no 0, lielākais ir 1',
    ],
    [
      'fractional quiz answer',
      (l) => (l.pages[1].blocks[1].correct = 0.5),
      'pages[1].blocks[1].correct: jābūt veselam skaitlim',
    ],
    [
      'empty visibleIn',
      (l) => (l.pages[0].visibleIn = []),
      'pages[0].visibleIn: vajag vismaz vienu mērķi; ja redzams visur, lauku izlaid',
    ],
    [
      'unknown target',
      (l) => (l.pages[0].blocks[0].visibleIn = ['web']),
      'pages[0].blocks[0].visibleIn[0]: jābūt vienam no: "training", "presentation"',
    ],
    [
      'date',
      (l) => (l.meta.createdAt = '04.12.2026'),
      'meta.createdAt: jābūt datumam formātā GGGG-MM-DD',
    ],
  ])('reports a Latvian message with a path: %s', (_name, change, expected) => {
    expect(issuesOf(change)).toEqual([expected]);
  });

  it.each<[object, string[]]>([
    [{ kp: { max: 10 } }, []],
    [{ kp: { max: 60 } }, ['pages[1].blocks[0].ranges.kp.max: jābūt 0–50']],
    [{ kp: { min: 5, max: 3 } }, ['pages[1].blocks[0].ranges.kp: min jābūt mazākam par max']],
    [{ kx: { max: 3 } }, ['pages[1].blocks[0].ranges: nezināms lauks: kx']],
    [
      { kp: { max: 1 }, tau: { min: 6 } },
      [
        'pages[1].blocks[0].ranges.kp: sākuma vērtība 2 ir ārpus slīdņa robežām 0–1',
        'pages[1].blocks[0].ranges.tau: sākuma vērtība 5 ir ārpus slīdņa robežām 6–100',
      ],
    ],
  ])('checks slider ranges: %j', (ranges, expected) => {
    expect(issuesOf((l) => (l.pages[1].blocks[0].ranges = ranges))).toEqual(expected);
  });

  it('reports an unknown locked parameter', () => {
    const [issue] = issuesOf((l) => (l.pages[1].blocks[0].locked = ['kx']));
    expect(issue).toMatch(/^pages\[1\]\.blocks\[0\]\.locked\[0\]: jābūt vienam no: "kp"/);
  });

  describe('a model from the library of models', () => {
    const model = () =>
      structuredClone(MODELS.custom.preset.config['model']) as ReturnType<typeof lesson>;
    const withCustom = (block: object) =>
      issuesOf((l) =>
        l.pages[1].blocks.push({
          id: 'savs',
          type: 'model',
          model: 'custom',
          version: 1,
          ...block,
        }),
      );

    it('is accepted with values and narrower sliders for its parameters', () => {
      expect(
        withCustom({
          config: { model: model(), R: 20 },
          locked: ['U'],
          ranges: { R: { max: 50 } },
        }),
      ).toEqual([]);
    });

    it('must pass the tests of its file', () => {
      const file = model();
      file.tests[0].expect.tau = 3;
      expect(withCustom({ config: { model: file } })).toEqual([
        'pages[1].blocks[4].config.model.tests[0].expect.tau: gaidīja tau = 3 s, bet iznāca 1 s',
      ]);
    });

    it('knows only the parameters of its file', () => {
      expect(
        withCustom({
          config: { model: model(), X: 1, R: 1000 },
          locked: ['Y'],
          ranges: { Z: { max: 1 }, R: { min: 50, max: 40 } },
        }),
      ).toEqual([
        'pages[1].blocks[4].config.X: modelim nav parametra "X"',
        'pages[1].blocks[4].config.R: jābūt 1–100',
        'pages[1].blocks[4].locked[0]: modelim nav parametra "Y"',
        'pages[1].blocks[4].ranges.Z: modelim nav parametra "Z"',
        'pages[1].blocks[4].ranges.R: min jābūt mazākam par max',
      ]);
    });
  });

  it('handles input that is not an object', () => {
    expect(validateLesson(null)).toEqual({
      ok: false,
      issues: [{ path: 'nodarbība', message: 'jābūt objektam' }],
    });
  });
});

it('lesson.schema.json is up to date', () => {
  const file = new URL('../lesson.schema.json', import.meta.url);
  expect(readFileSync(file, 'utf8')).toBe(lessonJsonSchema());
});
