import { describe, expect, it } from 'vitest';
import { simulateOnOff, type OnOffConfig } from './simulate.ts';

const oven: OnOffConfig = {
  setpoint: 60,
  hysteresis: 4,
  ambient: 20,
  heating: 100,
  tau: 300,
  deadTime: 0,
  duration: 900,
};
const run = (change: Partial<OnOffConfig> = {}) => simulateOnOff({ ...oven, ...change });

describe('simulateOnOff', () => {
  it('without dead time stays exactly between the switching points', () => {
    const { metrics } = run();
    expect(metrics.low).toBeCloseTo(58, 9);
    expect(metrics.high).toBeCloseTo(62, 9);
  });

  it('agrees with the textbook formulas for the on and off times', () => {
    const on = 300 * Math.log((120 - 58) / (120 - 62));
    const off = 300 * Math.log((62 - 20) / (58 - 20));
    const { metrics } = run();
    expect(metrics.period).toBeCloseTo(on + off, 6);
    expect(metrics.duty).toBeCloseTo(on / (on + off), 6);
  });

  it('first switches off after the exponential warm-up', () => {
    expect(run().on[0]?.[1]).toBeCloseTo(300 * Math.log(100 / 58), 6);
    const { t, y } = run({ setpoint: 119, duration: 300 });
    expect(y.at(-1)).toBeCloseTo(20 + 100 * (1 - Math.exp(-1)), 9);
    expect(t.at(-1)).toBe(300);
  });

  it('dead time lets the temperature swing past the switching points', () => {
    const { metrics } = run({ deadTime: 10 });
    // For 10 s after the command the old power still acts.
    expect(metrics.high).toBeCloseTo(120 - (120 - 62) * Math.exp(-10 / 300), 6);
    expect(metrics.low).toBeCloseTo(20 + (58 - 20) * Math.exp(-10 / 300), 6);
  });

  it('a wider hysteresis switches less often and swings more', () => {
    const [narrow, wide] = [run({ hysteresis: 2 }).metrics, run({ hysteresis: 8 }).metrics];
    expect(wide.period).toBeGreaterThan(3 * (narrow.period as number));
    expect((wide.high as number) - (wide.low as number)).toBeCloseTo(8, 6);
  });

  it('reports no cycle when the heater is too weak or is not needed', () => {
    expect(run({ heating: 30 })).toMatchObject({ on: [[0, 900]], metrics: { period: null } });
    const warm = run({ setpoint: 10 });
    expect(warm.on).toEqual([]);
    expect(new Set(warm.y)).toEqual(new Set([20]));
  });

  it('time never goes back, and the fastest switching still ends', () => {
    const { t, on } = run({ hysteresis: 0.5, tau: 10, heating: 200, duration: 3600 });
    expect(t.every((time, i) => i === 0 || time >= (t[i - 1] as number))).toBe(true);
    expect(on.length).toBeGreaterThan(5000);
  });
});
