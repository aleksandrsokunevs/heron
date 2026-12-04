import { describe, expect, it } from 'vitest';
import { planSequence, positionAt, stateAt, stopAt, type Plan } from './simulate.ts';

const plan = (text: string): Plan => {
  const result = planSequence(text.split(' '));
  return result.ok ? result.plan : expect.fail(JSON.stringify(result.problem));
};
const problem = (text: string) => {
  const result = planSequence(text.split(' '));
  return result.ok ? null : result.problem;
};

describe('planSequence', () => {
  it('starts every step with the switches of the step before', () => {
    const { cylinders, steps } = plan('A+ B+ B- A-');
    expect(cylinders).toEqual(['A', 'B']);
    expect(steps.map((s) => s.needs)).toEqual([['a0'], ['a1'], ['b1'], ['b0']]);
    expect(steps.map((s) => s.to)).toEqual([
      { A: 1, B: 0 },
      { A: 1, B: 1 },
      { A: 1, B: 0 },
      { A: 0, B: 0 },
    ]);
  });

  it('moves two cylinders at once and waits for both', () => {
    const { steps } = plan('A+B+ (A−B−)');
    expect(steps[1]?.needs).toEqual(['a1', 'b1']);
  });

  it('a cylinder that retracts first is extended at the start', () => {
    expect(plan('A- A+').steps[0]?.from).toEqual({ A: 1 });
  });

  it('finds what cannot work', () => {
    expect(problem('A+ B')).toEqual({ kind: 'syntax', step: 1 });
    expect(problem('A+ D+')).toEqual({ kind: 'syntax', step: 1 });
    expect(problem('A+A- A+')).toEqual({ kind: 'twice', step: 0 });
    expect(problem('A+ B+ A+')).toEqual({ kind: 'already', step: 2, cylinder: 'A', to: 1 });
    expect(problem('A+ B+ B-')).toEqual({ kind: 'unfinished', cylinder: 'A' });
  });
});

describe('motion', () => {
  const square = plan('A+ B+ A- B-');

  it('a failed switch stops the sequence before the step that needs it', () => {
    expect(stopAt(square, 0, [])).toBe(Infinity);
    expect(stopAt(square, 0, ['b1'])).toBe(2);
    expect(stopAt(square, 2.5, ['b1'])).toBe(6);
    expect(stopAt(square, 0, ['b0'])).toBe(0);
  });

  it('is a function of time only', () => {
    const at = (mode: 'stopped' | 'step' | 'run', seconds: number, failed: string[] = []) =>
      positionAt(square, { mode, position: 0.5, at: 1000 }, failed, 2, 1000 + seconds * 1000);
    expect(at('stopped', 10)).toBe(0.5);
    expect(at('step', 0.5)).toBe(0.75);
    expect(at('step', 10)).toBe(1);
    expect(at('run', 10)).toBe(5.5);
    expect(at('run', 10, ['a1'])).toBe(1);
  });

  it('shows switches, valves and coils inside a step', () => {
    const middle = stateAt(square, 5.5, []);
    expect(middle).toMatchObject({
      step: 1,
      moving: true,
      positions: { A: 1, B: 0.5 },
      pressed: ['a1'],
      valves: { A: 1, B: 1 },
      signals: [{ cylinder: 'B', to: 1 }],
    });
    // The valve has a memory: it stays when the signal is gone.
    expect(stateAt(square, 6, ['b1'])).toMatchObject({
      step: 2,
      moving: false,
      pressed: ['a1'],
      valves: { A: 1, B: 1 },
      signals: [],
    });
  });
});
