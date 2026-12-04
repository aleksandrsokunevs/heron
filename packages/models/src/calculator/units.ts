// Units as a factor to SI and the powers of the base units, so that a formula can be checked too.

/** Powers of m, kg, s, A, K. */
export type Dimension = readonly [number, number, number, number, number];
export type Unit = { factor: number; offset: number; dimension: Dimension };

export const NO_DIMENSION: Dimension = [0, 0, 0, 0, 0];

const PREFIXES: Record<string, number> = {
  n: 1e-9,
  µ: 1e-6,
  m: 1e-3,
  c: 1e-2,
  d: 1e-1,
  h: 1e2,
  k: 1e3,
  M: 1e6,
  G: 1e9,
};

type Named = [factor: number, dimension: Dimension, prefixes?: string];
const PASCAL: Dimension = [-1, 1, -2, 0, 0];
const UNITS: Record<string, Named> = {
  m: [1, [1, 0, 0, 0, 0], 'nµmcdk'],
  g: [1e-3, [0, 1, 0, 0, 0], 'µmk'],
  t: [1e3, [0, 1, 0, 0, 0]],
  s: [1, [0, 0, 1, 0, 0], 'nµm'],
  min: [60, [0, 0, 1, 0, 0]],
  h: [3600, [0, 0, 1, 0, 0]],
  A: [1, [0, 0, 0, 1, 0], 'nµmk'],
  K: [1, [0, 0, 0, 0, 1], 'm'],
  l: [1e-3, [3, 0, 0, 0, 0], 'mcdh'],
  L: [1e-3, [3, 0, 0, 0, 0], 'mcdh'],
  N: [1, [1, 1, -2, 0, 0], 'mkM'],
  Pa: [1, PASCAL, 'mhkMG'],
  bar: [1e5, PASCAL, 'm'],
  J: [1, [2, 1, -2, 0, 0], 'mkMG'],
  W: [1, [2, 1, -3, 0, 0], 'nµmkMG'],
  V: [1, [2, 1, -3, -1, 0], 'nµmkM'],
  Ω: [1, [2, 1, -3, -2, 0], 'mkMG'],
  S: [1, [-2, -1, 3, 2, 0], 'nµmk'],
  F: [1, [-2, -1, 4, 2, 0], 'nµm'],
  H: [1, [2, 1, -2, -2, 0], 'nµm'],
  C: [1, [0, 0, 1, 1, 0], 'nµm'],
  T: [1, [0, 1, -2, -1, 0], 'nµm'],
  Wb: [1, [2, 1, -2, -1, 0], 'm'],
  Hz: [1, [0, 0, -1, 0, 0], 'kMG'],
  rad: [1, NO_DIMENSION, 'm'],
  '°': [Math.PI / 180, NO_DIMENSION],
  '%': [0.01, NO_DIMENSION],
  apgr: [1, NO_DIMENSION],
};

function named(symbol: string): Named | undefined {
  if (Object.hasOwn(UNITS, symbol)) return UNITS[symbol];
  const prefix = symbol[0] ?? '';
  const base = symbol.slice(1);
  const unit = Object.hasOwn(UNITS, base) ? UNITS[base] : undefined;
  if (!unit?.[2]?.includes(prefix)) return undefined;
  return [unit[0] * (PREFIXES[prefix] as number), unit[1]];
}

const POWERS: Record<string, string> = { '⁻': '-', '¹': '1', '²': '2', '³': '3', '⁴': '4' };

/** "N/mm²", "kg·m²", "l/min", "s^-1" or "" for a plain number. Null if it is unknown. */
export function parseUnit(text: string): Unit | null {
  const plain = text
    .trim()
    .replace(/[⁻¹²³⁴]+/g, (digits) => `^${[...digits].map((d) => POWERS[d]).join('')}`)
    .replace(/μ/g, 'µ')
    .replace(/Ω/g, 'Ω')
    .replace(/[⋅*]/g, '·')
    .replace(/\^\^/g, '^');
  if (plain === '') return { factor: 1, offset: 0, dimension: NO_DIMENSION };
  // A temperature on the Celsius scale starts elsewhere, so it cannot be a part of another unit.
  if (plain === '°C') return { factor: 1, offset: 273.15, dimension: [0, 0, 0, 0, 1] };

  let factor = 1;
  let dimension: Dimension = NO_DIMENSION;
  for (const [index, side] of plain.split('/').entries()) {
    if (index === 0 && side === '1') continue;
    for (const part of side.split('·')) {
      const [, symbol = '', power = '1'] = /^([^\d^\s-]+)(?:\^?(-?\d+))?$/.exec(part.trim()) ?? [];
      const unit = named(symbol);
      if (!unit) return null;
      const exponent = Number(power) * (index === 0 ? 1 : -1);
      factor *= unit[0] ** exponent;
      dimension = addPowers(dimension, unit[1], exponent);
    }
  }
  return { factor, offset: 0, dimension };
}

export const addPowers = (a: Dimension, b: Dimension, times = 1): Dimension =>
  a.map((power, i) => power + (b[i] as number) * times) as unknown as Dimension;

export const sameDimension = (a: Dimension, b: Dimension): boolean =>
  a.every((power, i) => Math.abs(power - (b[i] as number)) < 1e-9);

export const isPlain = (dimension: Dimension): boolean => sameDimension(dimension, NO_DIMENSION);
