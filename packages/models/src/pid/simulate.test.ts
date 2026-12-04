import { describe, expect, it } from 'vitest';
import { PID_PARAM_NAMES, PID_PARAMS, resolvePidConfig, type PidConfigInput } from './config.ts';
import { MAX_STEPS, simulatePidStep, type PidSeries, type SimulateOptions } from './simulate.ts';

const run = (input: PidConfigInput, options?: SimulateOptions) =>
  simulatePidStep(resolvePidConfig(input), options);

/** Linear interpolation of y at a given time. */
function yAt({ t, y }: PidSeries, time: number): number {
  const k = t.findIndex((value) => value >= time);
  if (k <= 0) return y[0] as number;
  const [t0, t1, y0, y1] = [t[k - 1], t[k], y[k - 1], y[k]] as [number, number, number, number];
  return y0 + ((time - t0) / (t1 - t0)) * (y1 - y0);
}

const last = (values: number[]) => values.at(-1) as number;

function expectRelative(actual: number, expected: number, tolerance: number) {
  expect(Math.abs(actual - expected) / Math.abs(expected)).toBeLessThan(tolerance);
}

describe('required physics tests (SPEC-0 section 3)', () => {
  it.each([
    [1, 5],
    [2.5, 0.7],
    [0.4, 60],
  ])('1. open loop: y(τ) ≈ 0.632·K for K=%f, τ=%f', (plantGain, tau) => {
    const series = run({ mode: 'open', plantGain, tau, setpoint: 1 });
    expectRelative(yAt(series, tau), 0.632 * plantGain, 0.01);
    expect(series.u.every((u) => u === 1)).toBe(true);
  });

  it.each([
    [1, 1],
    [4, 1],
    [3, 2],
  ])('2. P only: steady-state error = sp / (1 + Kp·K) for Kp=%f, K=%f', (kp, plantGain) => {
    const { metrics } = run({ kp, plantGain, setpoint: 2 });
    expectRelative(metrics.steadyStateError, 2 / (1 + kp * plantGain), 0.01);
  });

  it.each([0, 1])('3. integral action removes the steady-state error (θ=%f)', (deadTime) => {
    const { metrics } = run({ kp: 1, ki: 0.3, deadTime });
    expect(Math.abs(metrics.steadyStateError)).toBeLessThan(0.005);
  });

  it('4. all gains zero: y stays 0', () => {
    const { y, u } = run({ kp: 0, ki: 0, kd: 0 });
    expect(y.every((value) => value === 0)).toBe(true);
    expect(u.every((value) => value === 0)).toBe(true);
  });

  it('5. with dead time, a larger Kp gives a larger overshoot', () => {
    const overshoot = [1.5, 2.5, 3.5].map(
      (kp) => run({ kp, deadTime: 2, duration: 100 }).metrics.overshootPct,
    ) as [number, number, number];
    expect(overshoot[0]).toBeGreaterThan(0);
    expect(overshoot[1]).toBeGreaterThan(overshoot[0] + 1);
    expect(overshoot[2]).toBeGreaterThan(overshoot[1] + 1);
  });

  it('6. anti-windup reduces the overshoot when the output saturates', () => {
    const config = { kp: 2, ki: 1, uMax: 1.2, duration: 100 };
    const withAw = run(config).metrics.overshootPct;
    const without = run(config, { antiWindup: false }).metrics.overshootPct;
    expect(without).toBeGreaterThan(5);
    expect(withAw).toBeLessThan(without / 2);
  });

  it('7. no NaN or Infinity at any combination of parameter limits', () => {
    const names = PID_PARAM_NAMES.filter((n) => !['uMin', 'uMax', 'duration'].includes(n));
    for (let mask = 0; mask < 2 ** names.length; mask++) {
      const input: PidConfigInput = { duration: mask % 2 ? 1 : 20 };
      names.forEach((name, i) => {
        input[name] = mask & (1 << i) ? PID_PARAMS[name].max : PID_PARAMS[name].min;
      });
      const { y, u, metrics } = run(input);
      const bad = (value: number | null) => value !== null && !Number.isFinite(value);
      if (y.some(bad) || u.some(bad) || Object.values(metrics).some(bad)) {
        expect.fail(`non-finite result for ${JSON.stringify(input)}`);
      }
    }
  }, 60_000);
});

describe('comparison with analytic solutions', () => {
  it('8. very high gain without dead time: no false oscillation', () => {
    // Closed loop is first order: y = L/(1+L) · (1 − e^(−t(1+L)/τ)), L = Kp·K = 500
    const config = { kp: 50, plantGain: 10, tau: 100, uMax: 1000, duration: 10 };
    const series = run(config);
    const time = 100 / 501;
    expectRelative(yAt(series, time), (500 / 501) * (1 - Math.exp(-1)), 0.05);
    for (let k = 1; k < series.y.length; k++) {
      expect(series.y[k] as number).toBeGreaterThanOrEqual((series.y[k - 1] as number) - 1e-12);
    }
    expect(series.metrics.overshootPct).toBeLessThan(1e-6);
  });

  it('stays monotonic even when the step limit makes dt coarse', () => {
    const { metrics } = run({ kp: 50, plantGain: 10, tau: 0.1, uMax: 1000, duration: 1000 });
    expect(metrics.overshootPct).toBeLessThan(1e-6);
  });

  it('P control: time constant shortens to τ / (1 + Kp·K)', () => {
    const series = run({ kp: 4 });
    expectRelative(yAt(series, 1), 0.8 * (1 - Math.exp(-1)), 0.01);
  });

  it('PI control: overshoot matches the second-order formula', () => {
    // Kp = 0 makes the loop a pure second-order system: ωn² = K·Ki/τ, 2ζωn = 1/τ
    const [ki, tau] = [0.2, 5];
    const zeta = 1 / (2 * tau * Math.sqrt(ki / tau));
    const expected = 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta ** 2));
    expectRelative(run({ kp: 0, ki, tau }).metrics.overshootPct, expected, 0.01);
  });

  it('PD control: matches a fine explicit integration of the same equations', () => {
    // τ·y' = K·u − y,  x' = N·(e − x),  u = Kp·e + Kd·N·(e − x), with e = sp − y
    const [kp, kd, tau, n, dt] = [2, 1.5, 5, 10, 1e-5];
    let [y, x] = [0, 0];
    const series = run({ kp, kd, tau, uMin: -1000, uMax: 1000 });
    for (let k = 1; k <= 3 / dt; k++) {
      const e = 1 - y;
      const u = kp * e + kd * n * (e - x);
      x += dt * n * (e - x);
      y += (dt * (u - y)) / tau;
      if (k === Math.round(0.2 / dt)) expectRelative(yAt(series, 0.2), y, 0.02);
    }
    expectRelative(yAt(series, 3), y, 0.01);
  });

  it('dead time shifts the open-loop response', () => {
    const series = run({ mode: 'open', deadTime: 2 });
    expect(yAt(series, 1.99)).toBe(0);
    expectRelative(yAt(series, 7), 1 - Math.exp(-1), 0.01);
  });

  it('stability limit with dead time matches theory (Ku ≈ 4.6 for K=1, τ=5, θ=2)', () => {
    // atan(5ω) + 2ω = π gives ω ≈ 0.895, Ku = √(1 + (5ω)²) ≈ 4.59
    expect(run({ kp: 4.2, deadTime: 2, duration: 400 }).metrics.settlingTime2pct).not.toBeNull();
    expect(run({ kp: 5, deadTime: 2, duration: 400 }).metrics.settlingTime2pct).toBeNull();
  });
});

describe('metrics and limits', () => {
  it('first-order rise and settling times match the textbook values', () => {
    const { metrics } = run({ mode: 'open', tau: 5 });
    expectRelative(metrics.riseTime10_90 as number, 5 * Math.log(9), 0.01);
    expectRelative(metrics.settlingTime2pct as number, 5 * Math.log(50), 0.01);
    expect(metrics.overshootPct).toBe(0);
  });

  it('keeps the controller output within its limits', () => {
    const { u } = run({ kp: 50, ki: 5, kd: 5, uMin: -2, uMax: 3, deadTime: 1 });
    expect(Math.max(...u)).toBeLessThanOrEqual(3);
    expect(Math.min(...u)).toBeGreaterThanOrEqual(-2);
  });

  it('an unreachable setpoint ends at K·uMax', () => {
    const { y, metrics } = run({ kp: 5, ki: 1, setpoint: 20, uMax: 10 });
    expect(metrics.finalValue).toBe(10);
    expectRelative(last(y), 10, 0.01);
  });

  it('never exceeds the step budget by much and covers the whole duration', () => {
    for (const deadTime of [0, 0.001, 0.013, 50]) {
      const { t } = run({ tau: 100, deadTime, duration: 1000 });
      expect(t.length).toBeLessThan(2 * MAX_STEPS);
      expect(last(t)).toBeGreaterThanOrEqual(1000 - 1e-6);
    }
  });

  it('clamps the default duration to the allowed maximum', () => {
    expect(resolvePidConfig({ tau: 100, deadTime: 50 }).duration).toBe(1000);
    expect(resolvePidConfig({ tau: 5, deadTime: 2 }).duration).toBe(52);
  });
});
