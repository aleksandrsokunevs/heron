import { createTranslator, formatNumber } from '../i18n.ts';
import type { ModelDefinition, ParamModel, ParamSpec, ValuesInput } from '../params.ts';
import {
  CONSTANTS,
  evaluate,
  FormulaError,
  FUNCTIONS,
  namesIn,
  parseFormula,
  type Expression,
  type Quantity,
} from './expression.ts';
import { parseUnit, sameDimension, type Unit } from './units.ts';

const t = createTranslator({
  title: 'Formulu kalkulators',
  describe:
    'Modelis "calculator" aprēķina formulu ar mērvienībām. Laukā "formula" ir izteiksme, piemēram, "p * pi * D^2 / 4"; atļauts + − * / ^, iekavas, pi un funkcijas {functions} (sin, cos un tan argumentam vajag vienību ° vai rad). Laukā "result" ir rezultāta apzīmējums, nosaukums un vienība: {"symbol": "F", "label": "Spēks", "unit": "N"}. Laukā "variables" katram mainīgajam ir name (kā formulā), label, unit, value, min, max un, ja vajag, step. Vienības: m, g, t, s, min, h, A, K, °C, l, N, Pa, bar, J, W, V, Ω, S, F, H, C, T, Wb, Hz, rad, °, %, apgr ar parastajiem priedēkļiem un pakāpēm, piemēram, mm², m/s, N·m, l/min. Vienības pārrēķina modelis, tāpēc formulā nav pārrēķina koeficientu; ja formulas vienība neatbilst rezultāta vienībai, konfigurācija ir nederīga. Laukā "locked" uzskaita mainīgos, kurus skolēns nedrīkst mainīt.',
  syntax: 'formula nav saprotama, sākot ar {at}. zīmi',
  unknown: 'formulā ir "{name}", bet tāda mainīgā nav',
  units: 'formulā ir saskaitītas vai salīdzinātas dažādas vienības',
  resultUnit: 'formulas rezultāta vienība neatbilst vienībai "{unit}"',
  unit: 'nav zināma vienība "{unit}"',
  reserved: 'nosaukums "{name}" ir rezervēts',
  duplicate: 'mainīgais "{name}" jau ir',
  unused: 'mainīgais "{name}" formulā nav lietots',
  order: 'min jābūt mazākam par max',
  outside: 'sākuma vērtība {value} ir ārpus robežām {min}–{max}',
});

export type Variable = {
  name: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number | undefined;
};
export type CalculatorConfig = {
  formula: string;
  result: { symbol: string; label: string; unit: string };
  variables: readonly Variable[];
};

/** Letters, digits and a subscript: p, D, U_1, η. */
export const NAME_PATTERN = /^\p{L}[\p{L}\p{N}]*(_[\p{L}\p{N}]+)?$/u;
export const MAX_VARIABLES = 8;

const quantity = (value: number, { factor, offset, dimension }: Unit): Quantity => ({
  value: value * factor + offset,
  dimension,
});

export type Calculation = { expression: Expression; value: number };

/** The result in its unit, or null if the configuration is not valid. */
export function calculate(
  config: CalculatorConfig,
  values: Readonly<Record<string, unknown>>,
): Calculation | null {
  const target = parseUnit(config.result.unit);
  if (!target) return null;
  try {
    const expression = parseFormula(config.formula);
    const quantities: Record<string, Quantity> = {};
    for (const { name, unit } of config.variables) {
      const known = parseUnit(unit);
      if (!known) return null;
      quantities[name] = quantity(values[name] as number, known);
    }
    const { value, dimension } = evaluate(expression, quantities);
    if (!sameDimension(dimension, target.dimension)) return null;
    return { expression, value: (value - target.offset) / target.factor };
  } catch (error) {
    if (error instanceof FormulaError) return null;
    throw error;
  }
}

const RESERVED = new Set<string>([...FUNCTIONS, ...Object.keys(CONSTANTS)]);

type Problem = { path: (string | number)[]; message: string };

function checkVariables(variables: readonly Variable[]): Problem[] {
  return variables.flatMap(({ name, unit, value, min, max }, index) => {
    const at = (field: string, message: string) => ({
      path: ['variables', index, field],
      message,
    });
    const problems: Problem[] = [];
    if (RESERVED.has(name)) problems.push(at('name', t('reserved', { name })));
    if (variables.findIndex((v) => v.name === name) < index) {
      problems.push(at('name', t('duplicate', { name })));
    }
    if (!parseUnit(unit)) problems.push(at('unit', t('unit', { unit })));
    if (min >= max) problems.push(at('max', t('order')));
    else if (value < min || value > max) {
      const limits = { min: formatNumber(min, 4), max: formatNumber(max, 4) };
      problems.push(at('value', t('outside', { value: formatNumber(value, 4), ...limits })));
    }
    return problems;
  });
}

/** Also checks the dimensions, which finds most mistakes in a formula. */
export function checkCalculator(config: CalculatorConfig): Problem[] {
  const problems = checkVariables(config.variables);
  const target = parseUnit(config.result.unit);
  if (!target) {
    const { unit } = config.result;
    problems.push({ path: ['result', 'unit'], message: t('unit', { unit }) });
  }
  try {
    const expression = parseFormula(config.formula);
    const used = namesIn(expression);
    for (const name of used) {
      if (Object.hasOwn(CONSTANTS, name) || config.variables.some((v) => v.name === name)) continue;
      problems.push({ path: ['formula'], message: t('unknown', { name }) });
    }
    for (const [index, { name }] of config.variables.entries()) {
      if (!used.includes(name)) {
        problems.push({
          path: ['variables', index, 'name'],
          message: t('unused', { name }),
        });
      }
    }
    if (problems.length > 0) return problems;
    const quantities = Object.fromEntries(
      config.variables.map((v) => [v.name, quantity(v.value, parseUnit(v.unit) as Unit)]),
    );
    const { dimension } = evaluate(expression, quantities);
    if (!sameDimension(dimension, (target as Unit).dimension)) {
      const unit = config.result.unit || '1';
      problems.push({ path: ['result', 'unit'], message: t('resultUnit', { unit }) });
    }
  } catch (error) {
    if (!(error instanceof FormulaError)) throw error;
    const { problem } = error;
    const message =
      problem.kind === 'syntax'
        ? t('syntax', { at: problem.at + 1 })
        : problem.kind === 'unknown'
          ? t('unknown', { name: problem.name })
          : t('units');
    problems.push({ path: ['formula'], message });
  }
  return problems;
}

/** About a hundred slider steps, each a round number. */
export function naturalStep(min: number, max: number): number {
  const raw = (max - min) / 100;
  if (!(raw > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 5, 10].findLast((f) => f * power <= raw * 1.0001) ?? 1;
  return Number((factor * power).toPrecision(3));
}

export function calculatorParams(config: ValuesInput): ParamModel {
  const variables = (config as CalculatorConfig).variables ?? [];
  const find = (name: string) => variables.find((v) => v.name === name) as Variable;
  const params: Record<string, ParamSpec> = Object.fromEntries(
    variables.map(({ name, value, min, max, step }) => [
      name,
      { default: value, min, max, step: step ?? naturalStep(min, max) },
    ]),
  );
  return {
    params,
    choices: {},
    resolve: () => Object.fromEntries(variables.map(({ name, value }) => [name, value])),
    text: (name) => {
      const { label, unit } = find(name);
      return { label: label || name, symbol: name.replace('_', ''), unit };
    },
    active: () => variables.map(({ name }) => name),
  };
}

export const calculator: ModelDefinition = {
  model: 'calculator',
  title: t('title'),
  area: 'common',
  paramsOf: calculatorParams,
  preset: {
    config: {
      formula: 'p * pi * D^2 / 4',
      result: { symbol: 'F', label: 'Spēks', unit: 'N' },
      variables: [
        { name: 'p', label: 'Spiediens', unit: 'bar', value: 6, min: 1, max: 10 },
        { name: 'D', label: 'Virzuļa diametrs', unit: 'mm', value: 32, min: 10, max: 100 },
      ],
    },
  },
  describe: () => t('describe', { functions: FUNCTIONS.join(', ') }),
};
