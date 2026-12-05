// Checks a model file and calculates it: values from formulas, states in time by RK4.
// Everything is in SI units inside and in the units of the file outside.
import {
  CONSTANTS,
  evaluate,
  FormulaError,
  FUNCTIONS,
  namesIn,
  parseFormula,
  type Expression,
  type Quantity,
} from '../calculator/expression.ts';
import {
  addPowers,
  isPlain,
  parseUnit,
  sameDimension,
  type Dimension,
  type Unit,
} from '../calculator/units.ts';
import { createTranslator, formatNumber, formatSignificant } from '../i18n.ts';
import type { ModelFile } from './format.ts';

const t = createTranslator({
  syntax: 'formula nav saprotama, sākot ar {at}. zīmi',
  unknown: 'formulā ir "{name}", bet tāda nosaukuma nav',
  later: 'formulā ir "{name}", bet to var lietot tikai {where}',
  units: 'formulas vienības nesaskan (piem., m saskaitīti ar s, vai sinuss no garuma)',
  unit: 'nav zināma vienība "{unit}"',
  resultUnit: 'formula dod citu lielumu, nevis "{unit}"',
  rateUnit: 'izmaiņas ātrumam jābūt "{unit}" laika vienībā',
  endUnit: 'beigām jābūt laikam vai skaitlim laika vienībā',
  reserved: 'nosaukums "{name}" ir rezervēts',
  duplicate: 'nosaukums "{name}" jau ir',
  order: 'min jābūt mazākam par max',
  outside: 'vērtība {value} ir ārpus robežām {min}–{max}',
  noSimulation: '"{name}" mainās laikā, bet modelim nav simulācijas',
  notShown: 'grafikā var rādīt stāvokļus, līknes, parametrus un vērtības',
  chartOnly: 'grafiks vajadzīgs tikai modelim ar simulāciju',
  series: 'grafikā var būt ne vairāk par 2 līknēm, kas mainās laikā',
  axes: 'grafikā var būt ne vairāk par 2 dažādām vienībām (mA un A ir dažādas)',
  valuesOnly: 'rādīt var parametrus un vērtības; stāvokli laikā rāda grafikā',
  needsAt: '"{name}" mainās laikā, tāpēc testam vajag "at"',
  failed: 'gaidīja {name} = {expected}, bet iznāca {actual}',
  broken: 'aprēķinā iznāca dalīšana ar nulli vai cits nederīgs skaitlis',
  'where.values': 'pēc tam, kad tas ir aprēķināts',
  'where.time': 'simulācijā (stāvokļos un līknēs)',
});

export type Problem = { path: (string | number)[]; message: string };
type Kind = 'param' | 'value' | 'time' | 'state' | 'curve';

const RESERVED = new Set<string>([...FUNCTIONS, ...Object.keys(CONSTANTS), 't', 'model']);

type Formula = { expression: Expression; names: string[] };
type Compiled = {
  file: ModelFile;
  units: Map<string, Unit>;
  time: Unit;
  values: Map<string, Formula>;
  initial: Map<string, Formula>;
  rates: Map<string, Formula>;
  curves: Map<string, Formula>;
  end: Formula | null;
};

/** Values of all parameters, values and the last moment of the time series, in file units. */
export type Result = {
  values: Readonly<Record<string, number>>;
  series: SeriesResult | null;
};
export type SeriesResult = {
  /** In the unit of the time. */
  t: number[];
  lines: Readonly<Record<string, number[]>>;
  /** It stopped early because a number was not finite. */
  broken: boolean;
};

const toSi = (value: number, { factor, offset }: Unit) => value * factor + offset;
const fromSi = (value: number, { factor, offset }: Unit) => (value - offset) / factor;

/**
 * A result in the unit it is meant to be in. A formula without any names, such as "0" or "5",
 * means a value in that unit, so that nobody has to write units into numbers.
 */
function inUnit(quantity: Quantity, formula: Formula, unit: Unit): number | null {
  if (sameDimension(quantity.dimension, unit.dimension)) return quantity.value;
  if (formula.names.length === 0 && isPlain(quantity.dimension)) return toSi(quantity.value, unit);
  return null;
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The defaults of a file that is checked already, as in a lesson that was valid when it was saved.
 * The player uses this instead of the schema, which would make every exported file larger.
 */
export function withDefaults(input: unknown): ModelFile | null {
  if (!isObject(input)) return null;
  const { params, view, tests, values, simulation } = input;
  if (![params, view, tests].every(Array.isArray)) return null;
  const sim = isObject(simulation) && isObject(simulation['time']) ? simulation : null;
  return {
    ...input,
    values: values ?? [],
    simulation: sim
      ? {
          ...sim,
          time: { unit: 's', steps: 200, ...(sim['time'] as Loose) },
          curves: sim['curves'] ?? [],
        }
      : undefined,
    tests: (tests as Loose[]).map((test) => ({ params: {}, tolerance: 0.001, ...test })),
  } as ModelFile;
}

function compile(file: ModelFile): { compiled: Compiled | null; problems: Problem[] } {
  const problems: Problem[] = [];
  const kinds = new Map<string, Kind>();
  const units = new Map<string, Unit>();
  const add = (path: Problem['path'], name: string, kind: Kind, unitText: string) => {
    if (RESERVED.has(name))
      problems.push({ path: [...path, 'name'], message: t('reserved', { name }) });
    else if (kinds.has(name)) {
      problems.push({ path: [...path, 'name'], message: t('duplicate', { name }) });
    } else kinds.set(name, kind);
    const unit = parseUnit(unitText);
    if (unit) units.set(name, unit);
    else problems.push({ path: [...path, 'unit'], message: t('unit', { unit: unitText }) });
  };
  const { simulation } = file;
  file.params.forEach((p, i) => {
    add(['params', i], p.name, 'param', p.unit);
    if (p.min >= p.max) problems.push({ path: ['params', i, 'max'], message: t('order') });
    else if (p.value < p.min || p.value > p.max) {
      const shown = {
        value: formatNumber(p.value, 4),
        min: formatNumber(p.min, 4),
        max: formatNumber(p.max, 4),
      };
      problems.push({ path: ['params', i, 'value'], message: t('outside', shown) });
    }
  });
  file.values.forEach((v, i) => add(['values', i], v.name, 'value', v.unit));
  simulation?.states.forEach((s, i) => add(['simulation', 'states', i], s.name, 'state', s.unit));
  simulation?.curves.forEach((c, i) => add(['simulation', 'curves', i], c.name, 'curve', c.unit));
  const time = parseUnit(simulation?.time.unit ?? 's');
  if (simulation && (!time || !sameDimension(time.dimension, [0, 0, 1, 0, 0]))) {
    const unit = simulation.time.unit;
    problems.push({ path: ['simulation', 'time', 'unit'], message: t('unit', { unit }) });
  }
  if (problems.length > 0) return { compiled: null, problems };

  // Dimensions only: every name stands for one of its unit.
  const sample: Record<string, Quantity> = { t: { value: 1, dimension: [0, 0, 1, 0, 0] } };
  for (const [name, unit] of units) sample[name] = { value: 1, dimension: unit.dimension };

  /** Which names a formula of this kind may use, as defined so far. */
  const known = new Set<string>(file.params.map((p) => p.name));
  const parse = (
    path: Problem['path'],
    source: string,
    target: Dimension | 'time-or-plain',
    message: string,
  ): Formula | null => {
    try {
      const expression = parseFormula(source);
      const names = namesIn(expression).filter((n) => !Object.hasOwn(CONSTANTS, n));
      for (const name of names) {
        if (known.has(name)) continue;
        const kind = kinds.get(name);
        const where = kind === 'value' ? 'where.values' : 'where.time';
        const text =
          kind || name === 't' ? t('later', { name, where: t(where) }) : t('unknown', { name });
        problems.push({ path, message: text });
        return null;
      }
      const { dimension } = evaluate(expression, sample);
      const plainNumber = names.length === 0 && isPlain(dimension);
      const fits =
        target === 'time-or-plain'
          ? plainNumber || sameDimension(dimension, [0, 0, 1, 0, 0])
          : plainNumber || sameDimension(dimension, target);
      if (!fits) {
        problems.push({ path, message });
        return null;
      }
      return { expression, names };
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error;
      const { problem } = error;
      const text =
        problem.kind === 'syntax'
          ? t('syntax', { at: problem.at + 1 })
          : problem.kind === 'unknown'
            ? t('unknown', { name: problem.name })
            : t('units');
      problems.push({ path, message: text });
      return null;
    }
  };
  const dimensionOf = (name: string) => (units.get(name) as Unit).dimension;
  const resultUnit = (unit: string) => t('resultUnit', { unit: unit || '1' });

  const values = new Map<string, Formula>();
  file.values.forEach((v, i) => {
    const formula = parse(
      ['values', i, 'formula'],
      v.formula,
      dimensionOf(v.name),
      resultUnit(v.unit),
    );
    if (formula) values.set(v.name, formula);
    known.add(v.name);
  });

  const initial = new Map<string, Formula>();
  const rates = new Map<string, Formula>();
  const curves = new Map<string, Formula>();
  let end: Formula | null = null;
  if (simulation) {
    const at = ['simulation', 'time', 'end'];
    end = parse(at, simulation.time.end, 'time-or-plain', t('endUnit'));
    simulation.states.forEach((s, i) => {
      const path = ['simulation', 'states', i];
      const formula = parse(
        [...path, 'initial'],
        s.initial,
        dimensionOf(s.name),
        resultUnit(s.unit),
      );
      if (formula) initial.set(s.name, formula);
    });
    known.add('t');
    for (const s of simulation.states) known.add(s.name);
    simulation.curves.forEach((c, i) => {
      const path = ['simulation', 'curves', i, 'formula'];
      const formula = parse(path, c.formula, dimensionOf(c.name), resultUnit(c.unit));
      if (formula) curves.set(c.name, formula);
      known.add(c.name);
    });
    simulation.states.forEach((s, i) => {
      const rate = addPowers(dimensionOf(s.name), [0, 0, 1, 0, 0], -1);
      const path = ['simulation', 'states', i, 'rate'];
      const formula = parse(path, s.rate, rate, t('rateUnit', { unit: s.unit || '1' }));
      if (formula) rates.set(s.name, formula);
    });
  }

  checkView(file, kinds, problems);
  checkTests(file, kinds, problems);
  if (problems.length > 0) return { compiled: null, problems };
  return {
    compiled: { file, units, time: time as Unit, values, initial, rates, curves, end },
    problems,
  };
}

function checkView(file: ModelFile, kinds: Map<string, Kind>, problems: Problem[]): void {
  file.view.forEach((block, i) => {
    const path = ['view', i];
    if (block.type === 'values') {
      block.show.forEach((name, j) => {
        const kind = kinds.get(name);
        if (kind === 'param' || kind === 'value') return;
        const message = kind ? t('valuesOnly') : t('unknown', { name });
        problems.push({ path: [...path, 'show', j], message });
      });
      return;
    }
    if (!file.simulation) {
      problems.push({ path, message: t('chartOnly') });
      return;
    }
    const units = new Set<string>();
    let series = 0;
    block.lines.forEach((name, j) => {
      const kind = kinds.get(name);
      if (!kind || kind === 'time') {
        problems.push({
          path: [...path, 'lines', j],
          message: kind ? t('notShown') : t('unknown', { name }),
        });
        return;
      }
      if (kind === 'state' || kind === 'curve') series++;
      units.add(unitOf(file, name));
    });
    if (series > 2) problems.push({ path: [...path, 'lines'], message: t('series') });
    if (units.size > 2) problems.push({ path: [...path, 'lines'], message: t('axes') });
  });
}

function checkTests(file: ModelFile, kinds: Map<string, Kind>, problems: Problem[]): void {
  file.tests.forEach((test, i) => {
    const path = ['tests', i];
    for (const [name, value] of Object.entries(test.params)) {
      const param = file.params.find((p) => p.name === name);
      if (!param)
        problems.push({ path: [...path, 'params', name], message: t('unknown', { name }) });
      else if (value < param.min || value > param.max) {
        const shown = {
          value: formatNumber(value, 4),
          min: formatNumber(param.min, 4),
          max: formatNumber(param.max, 4),
        };
        problems.push({ path: [...path, 'params', name], message: t('outside', shown) });
      }
    }
    for (const name of Object.keys(test.expect)) {
      const kind = kinds.get(name);
      if (!kind)
        problems.push({ path: [...path, 'expect', name], message: t('unknown', { name }) });
      else if ((kind === 'state' || kind === 'curve') && test.at === undefined) {
        problems.push({ path: [...path, 'expect', name], message: t('needsAt', { name }) });
      }
    }
  });
}

const GREEK: Readonly<Record<string, string>> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  eta: 'η',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  omega: 'ω',
};

/** How a name is shown: "tau" as τ and "U_1" as U1, since a file can only use plain letters. */
export function symbolOf(name: string): string {
  const [base = '', index = ''] = name.split('_');
  return (Object.hasOwn(GREEK, base) ? GREEK[base] : base) + index;
}

/** The unit as the file writes it. */
export function unitOf(file: ModelFile, name: string): string {
  const all = [
    ...file.params,
    ...file.values,
    ...(file.simulation?.states ?? []),
    ...(file.simulation?.curves ?? []),
  ];
  return all.find((item) => item.name === name)?.unit ?? '';
}

/** Label of anything the model has. */
export function labelOf(file: ModelFile, name: string): string {
  const all = [
    ...file.params,
    ...file.values,
    ...(file.simulation?.states ?? []),
    ...(file.simulation?.curves ?? []),
  ];
  return all.find((item) => item.name === name)?.label ?? name;
}

function run(model: Compiled, input: Readonly<Record<string, number>>, until?: number): Result {
  const { file, units } = model;
  const quantities: Record<string, Quantity> = {};
  const set = (name: string, si: number) => {
    quantities[name] = { value: si, dimension: (units.get(name) as Unit).dimension };
  };
  const valueIn = (formula: Formula, unit: Unit) =>
    inUnit(evaluate(formula.expression, quantities), formula, unit) as number;
  const value = (formula: Formula, name: string) => valueIn(formula, units.get(name) as Unit);
  for (const p of file.params)
    set(p.name, toSi(input[p.name] ?? p.value, units.get(p.name) as Unit));
  for (const v of file.values) set(v.name, value(model.values.get(v.name) as Formula, v.name));

  const shown = (name: string) =>
    fromSi((quantities[name] as Quantity).value, units.get(name) as Unit);
  const statics = Object.fromEntries(
    [...file.params, ...file.values].map(({ name }) => [name, shown(name)]),
  );
  const { simulation } = file;
  if (!simulation || !model.end) return { values: statics, series: null };

  const endQuantity = evaluate(model.end.expression, quantities);
  const fullEnd = inUnit(endQuantity, model.end, model.time) as number;
  const end = until === undefined ? fullEnd : toSi(until, model.time);
  const steps =
    until === undefined
      ? simulation.time.steps
      : Math.max(1, Math.ceil((simulation.time.steps * end) / Math.max(fullEnd, 1e-300)));
  const { states, curves } = simulation;
  const dt = end / steps;

  const atMoment = (time: number, y: readonly number[]) => {
    quantities['t'] = { value: time, dimension: [0, 0, 1, 0, 0] };
    states.forEach((s, i) => set(s.name, y[i] as number));
    for (const c of curves) set(c.name, value(model.curves.get(c.name) as Formula, c.name));
  };
  const derivative = (time: number, y: readonly number[]) => {
    atMoment(time, y);
    return states.map((s, i) => valueIn(model.rates.get(s.name) as Formula, rateUnits[i] as Unit));
  };
  // A rate is in SI units of the state per second.
  const rateUnits: Unit[] = states.map((s) => ({
    factor: 1,
    offset: 0,
    dimension: addPowers((units.get(s.name) as Unit).dimension, [0, 0, 1, 0, 0], -1),
  }));

  let y = states.map((s) => value(model.initial.get(s.name) as Formula, s.name));
  const times: number[] = [];
  const lines: Record<string, number[]> = Object.fromEntries(
    [...states, ...curves].map(({ name }) => [name, []]),
  );
  const record = (time: number) => {
    atMoment(time, y);
    times.push(fromSi(time, model.time));
    for (const { name } of [...states, ...curves]) (lines[name] as number[]).push(shown(name));
  };
  let broken = !y.every(Number.isFinite) || !(end >= 0);
  if (!broken) record(0);
  for (let step = 0; step < steps && !broken; step++) {
    const time = step * dt;
    const k1 = derivative(time, y);
    const k2 = derivative(
      time + dt / 2,
      y.map((v, i) => v + (dt / 2) * (k1[i] as number)),
    );
    const k3 = derivative(
      time + dt / 2,
      y.map((v, i) => v + (dt / 2) * (k2[i] as number)),
    );
    const k4 = derivative(
      time + dt,
      y.map((v, i) => v + dt * (k3[i] as number)),
    );
    const next = y.map(
      (v, i) =>
        v +
        (dt / 6) *
          ((k1[i] as number) + 2 * (k2[i] as number) + 2 * (k3[i] as number) + (k4[i] as number)),
    );
    if (!next.every(Number.isFinite)) broken = true;
    else {
      y = next;
      record((step + 1) * dt);
      if (!Object.values(lines).every((line) => Number.isFinite(line.at(-1)))) broken = true;
    }
  }
  return { values: statics, series: { t: times, lines, broken } };
}

/** A checked model that can be calculated, or what is wrong with it. */
export type ModelCheck =
  | {
      ok: true;
      file: ModelFile;
      calculate: (values: Readonly<Record<string, number>>) => Result;
      tests: number;
    }
  | { ok: false; file: ModelFile | null; problems: Problem[] };

/** Checks names, units and order, and runs the tests of a file whose form is right. */
export function checkFile(file: ModelFile): ModelCheck {
  const { compiled, problems } = compile(file);
  if (!compiled) return { ok: false, file, problems };
  const failures = runTests(compiled);
  if (failures.length > 0) return { ok: false, file, problems: failures };
  const calculate = (values: Readonly<Record<string, number>>) => run(compiled, values);
  return { ok: true, file, calculate, tests: file.tests.length };
}

/** The same object gives the same answer without work. */
export function cached(check: (input: unknown) => ModelCheck) {
  const cache = new WeakMap<object, ModelCheck>();
  return (input: unknown): ModelCheck => {
    if (typeof input !== 'object' || input === null) return check(input);
    const known = cache.get(input);
    if (known) return known;
    const result = check(input);
    cache.set(input, result);
    return result;
  };
}

const BROKEN: Problem = { path: [], message: 'modeļa fails nav derīgs' };

/** For a file that was checked before, such as one in a lesson: no schema, only the engine. */
export const runModelFile = cached((input) => {
  const file = withDefaults(input);
  if (!file) return { ok: false, file: null, problems: [BROKEN] };
  try {
    return checkFile(file);
  } catch {
    // A file that was changed by hand after the check may have any shape.
    return { ok: false, file: null, problems: [BROKEN] };
  }
});

function runTests(model: Compiled): Problem[] {
  const { file } = model;
  return file.tests.flatMap((test, i) => {
    const result = run(model, test.params, test.at);
    const problems: Problem[] = [];
    for (const [name, expected] of Object.entries(test.expect)) {
      const line = result.series?.lines[name];
      const actual = line ? (line.at(-1) as number) : (result.values[name] as number);
      if (line && result.series?.broken) {
        problems.push({ path: ['tests', i], message: t('broken') });
        continue;
      }
      const ok = Math.abs(actual - expected) <= test.tolerance * Math.abs(expected) + 1e-12;
      if (ok) continue;
      const unit = unitOf(file, name);
      const show = (v: number) => `${formatSignificant(v, 6)} ${unit}`.trim();
      problems.push({
        path: ['tests', i, 'expect', name],
        message: t('failed', {
          name,
          expected: show(expected),
          actual: Number.isFinite(actual) ? show(actual) : '—',
        }),
      });
    }
    return problems;
  });
}
