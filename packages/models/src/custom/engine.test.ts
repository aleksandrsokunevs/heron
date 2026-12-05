import { describe, expect, it } from 'vitest';
import { checkModelFile, runModelFile, symbolOf, type ModelCheck } from './check.ts';
import type { ModelFileInput } from './format.ts';

const base = {
  format: 'heron-model' as const,
  version: 1 as const,
  area: 'electronics' as ModelFileInput['area'],
  summary: 'Pārbaudei.',
  meta: { authors: ['Tests'], license: 'CC-BY-SA-4.0' },
};

const rc: ModelFileInput = {
  ...base,
  id: 'rc-uzlade',
  title: 'RC uzlāde',
  params: [
    { name: 'U', label: 'Avota spriegums', unit: 'V', value: 12, min: 1, max: 24 },
    { name: 'R', label: 'Pretestība', unit: 'kΩ', value: 10, min: 1, max: 100 },
    { name: 'C', label: 'Kapacitāte', unit: 'µF', value: 100, min: 1, max: 1000 },
  ],
  values: [{ name: 'tau', label: 'Laika konstante', unit: 's', formula: 'R * C' }],
  simulation: {
    time: { unit: 's', end: '5 * tau', steps: 200 },
    states: [{ name: 'u', label: 'Spriegums', unit: 'V', initial: '0', rate: '(U - u) / (R * C)' }],
    curves: [{ name: 'i', label: 'Strāva', unit: 'mA', formula: '(U - u) / R' }],
  },
  view: [
    { type: 'chart', lines: ['u', 'U'] },
    { type: 'values', show: ['tau'] },
  ],
  tests: [
    { name: 'τ = R·C', expect: { tau: 1 } },
    {
      name: 'Pēc τ ir 63,2 %',
      at: 1,
      expect: { u: 12 * (1 - Math.exp(-1)), i: 1.2 * Math.exp(-1) },
    },
    { params: { R: 20 }, at: 0, expect: { u: 0, i: 0.6 } },
  ],
};

const working = (input: ModelFileInput) => {
  const check = checkModelFile(input);
  if (!check.ok) expect.fail(JSON.stringify(check.problems));
  return check;
};

const problemsOf = (input: unknown) => {
  const check: ModelCheck = checkModelFile(input);
  return check.ok ? [] : check.problems.map(({ path, message }) => `${path.join('.')}: ${message}`);
};

describe('a model file', () => {
  it('calculates values and a time series in its own units', () => {
    const check = working(rc);
    expect(check.tests).toBe(3);
    const { values, series } = check.calculate({ U: 12, R: 10, C: 100 });
    expect(values['tau']).toBeCloseTo(1, 12);
    expect(series?.t).toHaveLength(201);
    expect(series?.t.at(-1)).toBeCloseTo(5, 12);
    expect(series?.lines['u']?.at(-1)).toBeCloseTo(12 * (1 - Math.exp(-5)), 6);
    expect(series?.lines['i']?.[0]).toBeCloseTo(1.2, 12);
    expect(series?.broken).toBe(false);
  });

  it('follows a slider', () => {
    const { values, series } = working(rc).calculate({ U: 6, R: 47, C: 10 });
    expect(values['tau']).toBeCloseTo(0.47, 12);
    expect(series?.t.at(-1)).toBeCloseTo(2.35, 12);
    expect(series?.lines['u']?.at(-1)).toBeCloseTo(6 * (1 - Math.exp(-5)), 6);
  });

  it('works with degrees Celsius, whose zero is elsewhere', () => {
    const cooling: ModelFileInput = {
      ...base,
      id: 'atdzisana',
      title: 'Ņūtona atdzišana',
      area: 'common',
      params: [
        { name: 'T_0', label: 'Sākuma temperatūra', unit: '°C', value: 90, min: 20, max: 100 },
        { name: 'T_v', label: 'Vides temperatūra', unit: '°C', value: 20, min: -20, max: 40 },
        { name: 'k', label: 'Laika konstante', unit: 'min', value: 10, min: 1, max: 60 },
      ],
      simulation: {
        time: { unit: 'min', end: '30' },
        states: [
          { name: 'T', label: 'Temperatūra', unit: '°C', initial: 'T_0', rate: '-(T - T_v) / k' },
        ],
      },
      view: [{ type: 'chart', lines: ['T', 'T_v'] }],
      tests: [{ at: 10, expect: { T: 20 + 70 * Math.exp(-1) } }],
    };
    const { series } = working(cooling).calculate({ T_0: 90, T_v: 20, k: 10 });
    expect(series?.t.at(-1)).toBe(30);
    expect(series?.lines['T']?.at(-1)).toBeCloseTo(20 + 70 * Math.exp(-3), 5);
  });

  it('can be only formulas, without time', () => {
    const air: ModelFileInput = {
      ...base,
      id: 'gaisa-paterins',
      title: 'Gaisa patēriņš',
      area: 'pneumatics',
      params: [
        { name: 'D', label: 'Virzuļa diametrs', unit: 'mm', value: 50, min: 10, max: 200 },
        { name: 's', label: 'Gājiens', unit: 'mm', value: 100, min: 10, max: 1000 },
        { name: 'p', label: 'Spiediens', unit: 'bar', value: 6, min: 1, max: 10 },
        { name: 'n', label: 'Cikli minūtē', unit: '1/min', value: 10, min: 1, max: 60 },
      ],
      values: [
        { name: 'A', label: 'Virzuļa laukums', unit: 'cm²', formula: 'pi * D^2 / 4' },
        {
          name: 'Q',
          label: 'Patēriņš',
          unit: 'l/min',
          formula: '2 * A * s * n * (p + 1 bar) / 1 bar',
        },
      ],
      view: [{ type: 'values', show: ['A', 'Q'] }],
      tests: [{ expect: { A: 19.635, Q: 27.489 }, tolerance: 0.001 }],
    };
    // "1 bar" is not a formula; the atmosphere has to be a parameter or a value.
    expect(problemsOf(air)).toEqual(['values.1.formula: formula nav saprotama, sākot ar 24. zīmi']);
    const fixed = structuredClone(air) as typeof air & { params: object[]; values: object[] };
    fixed.params.push({
      name: 'p_a',
      label: 'Atmosfēras spiediens',
      unit: 'bar',
      value: 1,
      min: 0.9,
      max: 1.1,
    });
    fixed.values[1] = {
      name: 'Q',
      label: 'Patēriņš',
      unit: 'l/min',
      formula: '2 * A * s * n * (p + p_a) / p_a',
    };
    const { values } = working(fixed).calculate({ D: 50, s: 100, p: 6, n: 10, p_a: 1 });
    expect(values['Q']).toBeCloseTo(2 * 19.635 * 10 * 10 * 7 * 1e-3, 2);
  });

  it('can switch and limit with step, min and max', () => {
    const tank: ModelFileInput = {
      ...rc,
      id: 'ieslegsana',
      params: [
        ...(rc.params as object[]),
        { name: 't_on', label: 'Ieslēgšanas brīdis', unit: 's', value: 1, min: 0, max: 3 },
      ] as ModelFileInput['params'],
      values: [],
      simulation: {
        time: { end: '4' },
        states: [
          {
            name: 'u',
            label: 'Spriegums',
            unit: 'V',
            initial: '0',
            rate: 'step(t - t_on) * (U - u) / (R * C)',
          },
        ],
        curves: [{ name: 'g', label: 'Ierobežots', unit: 'V', formula: 'min(u; U / 2)' }],
      },
      view: [{ type: 'chart', lines: ['u', 'g'] }],
      tests: [
        { at: 0.9, expect: { u: 0 } },
        { at: 2, expect: { u: 12 * (1 - Math.exp(-1)), g: 6 }, tolerance: 0.01 },
      ],
    };
    // The switch falls between two steps of RK4, which is less exact than 0.1 %.
    working(tank);
  });
});

describe('a mistake in a model file', () => {
  // Mistakes are made on purpose, so the shape of the file is not checked here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Loose = Record<string, any>;
  const change = (edit: (file: Loose) => void) => {
    const file = structuredClone(rc) as Loose;
    edit(file);
    return problemsOf(file);
  };

  it('is a wrong form', () => {
    expect(problemsOf({ format: 'cits' })[0]).toMatch(/^format: /);
    expect(change((f) => (f.id = 'Ar Atstarpēm'))).toEqual([
      'id: tikai mazie latīņu burti, cipari un "-" (piem., gaisa-paterins)',
    ]);
    expect(change((f) => (f.params = []))[0]).toBe('params: vajag 1–8');
  });

  it('is a name used twice, a reserved one or an unknown unit', () => {
    expect(change((f) => (f.values[0].name = 'R'))).toEqual([
      'values.0.name: nosaukums "R" jau ir',
    ]);
    expect(change((f) => (f.params[0].name = 'sin'))).toContain(
      'params.0.name: nosaukums "sin" ir rezervēts',
    );
    expect(change((f) => (f.params[0].unit = 'volti'))).toEqual([
      'params.0.unit: nav zināma vienība "volti"',
    ]);
  });

  it('is a name that is not there yet', () => {
    expect(change((f) => (f.values[0].formula = 'R * C * u / U'))).toEqual([
      'values.0.formula: formulā ir "u", bet to var lietot tikai simulācijā (stāvokļos un līknēs)',
    ]);
    expect(change((f) => (f.values[0].formula = 'R * x'))).toEqual([
      'values.0.formula: formulā ir "x", bet tāda nosaukuma nav',
    ]);
  });

  it('is a formula in other units', () => {
    expect(change((f) => (f.values[0].formula = 'R / C'))).toEqual([
      'values.0.formula: formula dod citu lielumu, nevis "s"',
    ]);
    expect(change((f) => (f.simulation.states[0].rate = '(U - u) / R'))).toEqual([
      'simulation.states.0.rate: izmaiņas ātrumam jābūt "V" laika vienībā',
    ]);
    expect(change((f) => (f.simulation.time.end = 'U'))).toEqual([
      'simulation.time.end: beigām jābūt laikam vai skaitlim laika vienībā',
    ]);
    expect(change((f) => (f.values[0].formula = 'R * C + U'))).toEqual([
      'values.0.formula: formulas vienības nesaskan (piem., m saskaitīti ar s, vai sinuss no garuma)',
    ]);
  });

  it('is a view that cannot be drawn', () => {
    expect(change((f) => (f.view[0].lines = ['u', 'i', 'tau']))).toEqual([
      'view.0.lines: grafikā var būt ne vairāk par 2 dažādām vienībām (mA un A ir dažādas)',
    ]);
    expect(change((f) => (f.view[1].show = ['u']))).toEqual([
      'view.1.show.0: rādīt var parametrus un vērtības; stāvokli laikā rāda grafikā',
    ]);
  });

  it('is a test that fails or cannot run', () => {
    expect(change((f) => (f.tests[0].expect.tau = 2))).toEqual([
      'tests.0.expect.tau: gaidīja tau = 2 s, bet iznāca 1 s',
    ]);
    expect(change((f) => delete f.tests[1].at)).toEqual([
      'tests.1.expect.u: "u" mainās laikā, tāpēc testam vajag "at"',
      'tests.1.expect.i: "i" mainās laikā, tāpēc testam vajag "at"',
    ]);
    expect(change((f) => (f.tests[2].params.R = 1000))).toEqual([
      'tests.2.params.R: vērtība 1000 ir ārpus robežām 1–100',
    ]);
  });
});

it('shows Greek names with Greek letters and indices without the underscore', () => {
  expect([symbolOf('tau'), symbolOf('omega_0'), symbolOf('U_1'), symbolOf('taupe')]).toEqual([
    'τ',
    'ω0',
    'U1',
    'taupe',
  ]);
});

describe('a file in a lesson, checked before', () => {
  it('gives the same result without the schema', () => {
    const fast = runModelFile(structuredClone(rc));
    if (!fast.ok) return expect.fail(JSON.stringify(fast.problems));
    const full = working(rc);
    const values = { U: 6, R: 47, C: 10 };
    expect(fast.calculate(values)).toEqual(full.calculate(values));
  });

  it('refuses anything that is not a model file, without throwing', () => {
    expect(runModelFile(null)).toMatchObject({ ok: false });
    expect(runModelFile({ params: [{}], view: [], tests: [] })).toMatchObject({ ok: false });
  });
});
