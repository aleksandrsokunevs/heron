/** Small pure helpers for drawing line charts as SVG. */
export type Scale = (value: number) => number;

export function linearScale(domain: [number, number], range: [number, number]): Scale {
  const factor = (range[1] - range[0]) / (domain[1] - domain[0]);
  return (value) => range[0] + (value - domain[0]) * factor;
}

/** Round tick values that cover [min, max]; the first and last tick enclose the data. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= raw * 0.999) ?? 10) * power;
  const first = Math.floor(min / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
}

export function extent(values: readonly number[]): [number, number] {
  let [min, max] = [Infinity, -Infinity];
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return [min, max];
}

/**
 * Builds an SVG path, keeping only the first, lowest, highest and last point of each pixel
 * column. The line looks the same as with every sample, but stays small for long simulations.
 */
export function linePath(xs: readonly number[], ys: readonly number[], x: Scale, y: Scale): string {
  const parts: string[] = [];
  const add = (i: number) => {
    const command = parts.length === 0 ? 'M' : 'L';
    parts.push(`${command}${x(xs[i] as number).toFixed(1)} ${y(ys[i] as number).toFixed(1)}`);
  };
  let start = 0;
  while (start < xs.length) {
    const column = Math.floor(x(xs[start] as number));
    let [low, high, end] = [start, start, start];
    for (let i = start; i < xs.length && Math.floor(x(xs[i] as number)) === column; i++) {
      if ((ys[i] as number) < (ys[low] as number)) low = i;
      if ((ys[i] as number) > (ys[high] as number)) high = i;
      end = i;
    }
    for (const i of [...new Set([start, low, high, end])].sort((a, b) => a - b)) add(i);
    start = end + 1;
  }
  return parts.join('');
}
