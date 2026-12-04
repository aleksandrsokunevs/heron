import { expect, it } from 'vitest';
import { extent, linearScale, linePath, niceTicks } from './chart.ts';

it('niceTicks encloses the data with round steps', () => {
  expect(niceTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  expect(niceTicks(0, 52)).toEqual([0, 20, 40, 60]);
  expect(niceTicks(-10, 10)).toEqual([-10, -5, 0, 5, 10]);
  expect(niceTicks(0, 0).length).toBeGreaterThan(1);
});

it('linePath keeps peaks while dropping redundant samples', () => {
  const n = 50_000;
  const xs = Array.from({ length: n }, (_, i) => i / n);
  const ys = xs.map((_, i) => (i === 12_345 ? 9 : 0));
  const path = linePath(xs, ys, linearScale([0, 1], [0, 300]), (v) => v);
  expect(path.startsWith('M0.0 0.0')).toBe(true);
  expect(path).toContain(' 9.0');
  expect(path.split('L').length).toBeLessThan(4 * 300);
});

it('extent finds the minimum and maximum', () => {
  expect(extent([3, -1, 2])).toEqual([-1, 3]);
});
