import { expect, it } from 'vitest';
import { solveResistors } from './simulate.ts';

it("Ohm's law: 12 V at 240 Ω", () => {
  const { total, source, r2 } = solveResistors({ circuit: 'single', voltage: 12, r1: 240, r2: 1 });
  expect(total).toBe(240);
  expect(source.current).toBeCloseTo(0.05, 12);
  expect(source.power).toBeCloseTo(0.6, 12);
  expect(r2).toBeNull();
});

it('voltage divider: 12 V over 1 kΩ and 2 kΩ', () => {
  const r = solveResistors({ circuit: 'series', voltage: 12, r1: 1000, r2: 2000 });
  expect(r.total).toBe(3000);
  expect(r.source.current).toBeCloseTo(0.004, 12);
  expect(r.r1.voltage).toBeCloseTo(4, 12);
  expect(r.r2?.voltage).toBeCloseTo(8, 12);
  expect(r.r1.power + (r.r2?.power ?? 0)).toBeCloseTo(r.source.power, 12);
});

it('current divider: 12 V at 300 Ω and 600 Ω in parallel', () => {
  const r = solveResistors({ circuit: 'parallel', voltage: 12, r1: 300, r2: 600 });
  expect(r.total).toBeCloseTo(200, 12);
  expect(r.source.current).toBeCloseTo(0.06, 12);
  expect(r.r1.current).toBeCloseTo(0.04, 12);
  expect(r.r2?.current).toBeCloseTo(0.02, 12);
});
