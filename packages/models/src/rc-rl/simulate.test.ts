import { describe, expect, it } from 'vitest';
import { rcRlAt, simulateRcRl, timeConstant, type RcRlConfig } from './simulate.ts';

const rc: RcRlConfig = {
  circuit: 'rc',
  action: 'on',
  voltage: 5,
  resistance: 10,
  capacitance: 100,
  coilResistance: 10,
  inductance: 100,
  duration: 5000,
};
const rl: RcRlConfig = { ...rc, circuit: 'rl', duration: 50 };

describe('RC', () => {
  it('τ = RC: 10 kΩ and 100 µF give 1 s', () => {
    expect(timeConstant(rc)).toBe(1000);
  });

  it('reaches 63 % after τ and 99 % after 5τ', () => {
    expect(rcRlAt(rc, 1000).voltage / 5).toBeCloseTo(0.632, 3);
    expect(rcRlAt(rc, 5000).voltage / 5).toBeCloseTo(0.993, 3);
  });

  it('the current starts at U / R and falls to 37 % after τ', () => {
    expect(rcRlAt(rc, 0).current).toBeCloseTo(0.5, 12);
    expect(rcRlAt(rc, 1000).current).toBeCloseTo(0.5 * 0.368, 3);
  });

  it('discharges to 37 % after τ with the current reversed', () => {
    const { voltage, current } = rcRlAt({ ...rc, action: 'off' }, 1000);
    expect(voltage).toBeCloseTo(1.839, 3);
    expect(current).toBeCloseTo(-0.184, 3);
  });
});

describe('RL', () => {
  it('τ = L/R: 100 mH and 10 Ω give 10 ms', () => {
    expect(timeConstant(rl)).toBe(10);
  });

  it('the current rises to U / R, the voltage of the coil falls from U', () => {
    expect(rcRlAt(rl, 10).current).toBeCloseTo(500 * 0.632, 0);
    expect(rcRlAt(rl, 0).voltage).toBe(5);
    expect(simulateRcRl(rl).maxCurrent).toBe(500);
  });

  it('the coil keeps the current flowing and its voltage changes sign', () => {
    const { voltage, current } = rcRlAt({ ...rl, action: 'off' }, 0);
    expect([voltage, current]).toEqual([-5, 500]);
  });

  it('obeys U = u_R + u_L all the time', () => {
    const { voltage, current } = simulateRcRl(rl);
    for (const [i, u] of voltage.entries()) {
      expect(u + ((current[i] as number) / 1000) * 10).toBeCloseTo(5, 9);
    }
  });
});
