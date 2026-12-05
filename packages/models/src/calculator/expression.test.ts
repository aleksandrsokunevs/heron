import { describe, expect, it } from 'vitest';
import {
  evaluate,
  FormulaError,
  namesIn,
  parseFormula,
  type FormulaProblem,
} from './expression.ts';
import { parseUnit } from './units.ts';

/** Evaluates with quantities like { p: '6 bar' } and converts the result to a unit. */
function calculate(formula: string, given: Record<string, string> = {}, unit = ''): number {
  const read = (text: string) => parseUnit(text) ?? expect.fail(`Unknown unit ${text}`);
  const quantities = Object.fromEntries(
    Object.entries(given).map(([name, text]) => {
      const [value, symbol = ''] = text.split(' ');
      const { factor, offset, dimension } = read(symbol);
      return [name, { value: Number(value) * factor + offset, dimension }];
    }),
  );
  const { value, dimension } = evaluate(parseFormula(formula), quantities);
  const target = read(unit);
  expect(dimension).toEqual(target.dimension);
  return (value - target.offset) / target.factor;
}

const problem = (formula: string, given = {}): FormulaProblem => {
  try {
    calculate(formula, given);
  } catch (error) {
    if (error instanceof FormulaError) return error.problem;
    throw error;
  }
  return expect.fail('No error');
};

describe('formulas', () => {
  it('follows the usual order of operations', () => {
    expect(calculate('2 + 3 * 4 ^ 2 / 2 - 1')).toBe(25);
    expect(calculate('-2^2')).toBe(-4);
    expect(calculate('2^3^2')).toBe(512);
    expect(calculate('10 - 4 - 3')).toBe(3);
    expect(calculate('2^-1 · (1,5 − 0.5)')).toBe(0.5);
    expect(calculate('sqrt(16) + ln(exp(2)) + log(1000)')).toBeCloseTo(9, 12);
  });

  it('calculates with units', () => {
    expect(calculate('p * pi * d^2 / 4', { p: '6 bar', d: '32 mm' }, 'N')).toBeCloseTo(482.5, 1);
    expect(calculate('U / R', { U: '12 V', R: '4 kΩ' }, 'mA')).toBeCloseTo(3, 9);
    expect(calculate('R * C', { R: '10 kΩ', C: '100 µF' }, 's')).toBeCloseTo(1, 9);
    expect(calculate('L / R', { L: '100 mH', R: '10 Ω' }, 'ms')).toBeCloseTo(10, 9);
    expect(calculate('sin(a)', { a: '30 °' })).toBeCloseTo(0.5, 9);
    expect(calculate('sqrt(2 * g * h)', { g: '9.81 m/s²', h: '5 m' }, 'km/h')).toBeCloseTo(35.7, 1);
    expect(calculate('T', { T: '20 °C' }, 'K')).toBeCloseTo(293.15, 9);
    expect(calculate('M * 2 * pi * n', { M: '10 N·m', n: '1500 apgr/min' }, 'kW')).toBeCloseTo(
      1.571,
      3,
    );
  });

  it('refuses sums of different quantities', () => {
    expect(problem('s + t', { s: '1 m', t: '1 s' })).toEqual({ kind: 'units' });
    expect(problem('sin(s)', { s: '1 m' })).toEqual({ kind: 'units' });
    expect(problem('2^s', { s: '1 m' })).toEqual({ kind: 'units' });
  });

  it('finds mistakes in the text', () => {
    expect(problem('2 +')).toEqual({ kind: 'syntax', at: 3 });
    expect(problem('2 $ 3')).toEqual({ kind: 'syntax', at: 2 });
    expect(problem('(2')).toEqual({ kind: 'syntax', at: 2 });
    expect(problem('a * b', { a: '1' })).toEqual({ kind: 'unknown', name: 'b' });
    expect(problem('alert(1)')).toEqual({ kind: 'unknown', name: 'alert' });
    expect(problem('constructor')).toEqual({ kind: 'unknown', name: 'constructor' });
    expect(problem('('.repeat(5000))).toMatchObject({ kind: 'syntax' });
    expect(problem('-'.repeat(5000))).toMatchObject({ kind: 'syntax' });
  });

  it('lists the names once', () => {
    expect(namesIn(parseFormula('a * b + sqrt(a)'))).toEqual(['a', 'b']);
  });
});

describe('units', () => {
  it('reads powers, prefixes and products', () => {
    expect(parseUnit('N/mm²')).toMatchObject({ factor: 1e6, dimension: [-1, 1, -2, 0, 0] });
    expect(parseUnit('cm3')?.factor).toBeCloseTo(1e-6, 15);
    expect(parseUnit('1/min')?.dimension).toEqual([0, 0, -1, 0, 0]);
    expect(parseUnit('s⁻¹')).toEqual(parseUnit('1/s'));
    expect(parseUnit('W/(m·K)')).toBeNull();
  });

  it('refuses unknown units', () => {
    for (const text of ['xyz', 'kbar', 'toString', 'm//s', '°C/s']) {
      expect(parseUnit(text), text).toBeNull();
    }
  });
});

describe('functions of two arguments and switches', () => {
  it('takes the smaller or the larger one of quantities in the same units', () => {
    expect(calculate('min(a; b)', { a: '2 m', b: '30 cm' }, 'cm')).toBeCloseTo(30, 12);
    expect(calculate('max(a, b)', { a: '2 m', b: '30 cm' }, 'm')).toBeCloseTo(2, 12);
    expect(() => calculate('min(a; b)', { a: '2 m', b: '3 s' }, 'm')).toThrow('units');
  });

  it('switches on when the argument reaches zero', () => {
    expect(calculate('step(t - t0)', { t: '1 s', t0: '2 s' })).toBe(0);
    expect(calculate('step(t - t0)', { t: '2 s', t0: '2 s' })).toBe(1);
  });

  it('needs every argument', () => {
    expect(() => parseFormula('max(a)')).toThrow('syntax');
    expect(() => parseFormula('sqrt(a; b)')).toThrow('syntax');
  });
});
