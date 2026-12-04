import { describe, expect, it } from 'vitest';
import { conductance, flowFactor, P0, simulateCylinder, type CylinderConfig } from './simulate.ts';

const base: CylinderConfig = {
  direction: 'extend',
  pressure: 6,
  piston: 32,
  rod: 12,
  stroke: 100,
  valve: 4,
  throttle: 20,
  load: 0,
  friction: 10,
};
const run = (change: Partial<CylinderConfig> = {}) => simulateCylinder({ ...base, ...change });

describe('simulateCylinder', () => {
  it('gives the forces of cylinder catalogues at 6 bar', () => {
    // Ø32/12: 483 N and 415 N, Ø50/20: 1178 N and 990 N.
    expect(run().force).toBeCloseTo(482.5, 1);
    expect(run({ direction: 'retract' }).force).toBeCloseTo(414.7, 1);
    expect(run({ piston: 50, rod: 20 }).force).toBeCloseTo(1178.1, 1);
    expect(run({ piston: 50, rod: 20, direction: 'retract' }).force).toBeCloseTo(989.6, 1);
    expect(run().usableForce).toBeCloseTo(482.5 * 0.9, 1);
  });

  it('the flow of a 4 mm valve agrees with its usual nominal flow', () => {
    // 6 → 5 bar; l/min. Catalogues give 400–500 l/min for this size.
    const flow = conductance(4) * 7e5 * flowFactor(6 / 7) * 60_000;
    expect(flow).toBeGreaterThan(400);
    expect(flow).toBeLessThan(500);
  });

  it('a choked throttle fixes the speed: v = C · p0 / A', () => {
    const ring = (Math.PI / 4) * (0.032 ** 2 - 0.012 ** 2);
    const expected = (conductance(4) * 0.1 * P0) / ring;
    expect(run({ throttle: 10 }).speed).toBeCloseTo(expected, 6);
    expect(run({ throttle: 10, pressure: 8 }).speed).toBeCloseTo(expected, 6);
    expect(run({ throttle: 5 }).speed).toBeCloseTo(expected / 2, 6);
    expect(run({ throttle: 10 }).time).toBeCloseTo(0.1 / expected, 6);
  });

  it('is slower with a load, a larger piston and a smaller valve', () => {
    const { speed } = run({ throttle: 100 });
    expect(run({ throttle: 100, load: 300 }).speed).toBeLessThan(speed);
    expect(run({ throttle: 100, piston: 50 }).speed).toBeLessThan(speed);
    expect(run({ throttle: 100, valve: 2 }).speed).toBeCloseTo(speed / 4, 3);
  });

  it('does not move a load above the usable force', () => {
    expect(run({ load: 434 }).speed).toBeGreaterThan(0);
    expect(run({ load: 435 })).toMatchObject({ speed: 0, time: null });
  });
});
