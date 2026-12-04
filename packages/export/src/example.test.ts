import { limitsOf } from '@heron/models';
import {
  PID_PARAMS,
  resolvePidConfig,
  simulatePidStep,
  type PidConfigInput,
  type PidParam,
} from '@heron/models/pid';
import { validateLesson, type Lesson } from '@heron/schema';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Every number stated in the example lesson must agree with the simulator.
const file = new URL('../../../examples/pid-ievads.json', import.meta.url);
const result = validateLesson(JSON.parse(readFileSync(file, 'utf8')));
const lesson = (result.ok ? result.lesson : expect.fail(JSON.stringify(result))) as Lesson;

function run(modelId: string, change: PidConfigInput) {
  const block = lesson.pages.flatMap((p) => p.blocks).find((b) => b.id === modelId);
  if (block?.type !== 'model' || block.model !== 'pid-step') throw new Error(`No model ${modelId}`);
  const changed = Object.keys(change);
  expect(block.locked?.filter((name) => changed.includes(name))).toEqual([]);
  // The learner must be able to set every value that the text mentions.
  for (const name of changed as PidParam[]) {
    const { min, max } = limitsOf(PID_PARAMS[name], block.ranges?.[name]);
    expect(change[name]).toBeGreaterThanOrEqual(min);
    expect(change[name]).toBeLessThanOrEqual(max);
  }
  return simulatePidStep(resolvePidConfig({ ...block.config, ...change }));
}

it('page 2: 63 % after τ, 98 % after 4τ, rise time doubles with τ', () => {
  const { t, y } = run('modelis-objekts', { tau: 8 });
  const at = (time: number) => y[t.findIndex((value) => value >= time)];
  expect(at(8)).toBeCloseTo(0.63, 2);
  expect(at(32)).toBeCloseTo(0.98, 2);
  expect(run('modelis-objekts', { tau: 5 }).metrics.riseTime10_90).toBeCloseTo(11, 1);
  expect(run('modelis-objekts', { tau: 10 }).metrics.riseTime10_90).toBeCloseTo(22, 1);
});

it.each([
  [1, 0.5],
  [4, 0.2],
  [9, 0.1],
])('page 3: Kp = %f leaves an error of %f', (kp, error) => {
  expect(run('modelis-p', { kp }).metrics.steadyStateError).toBeCloseTo(error, 2);
});

it('page 4: effect of Ki', () => {
  const metrics = (ki: number) => run('modelis-pi', { ki }).metrics;
  expect(metrics(0.1)).toMatchObject({ overshootPct: 0, settlingTime2pct: null });
  expect(metrics(0.2).overshootPct).toBeLessThan(0.1);
  expect(metrics(0.2).settlingTime2pct).toBeCloseTo(20, -0.5);
  expect(metrics(0.5).overshootPct).toBeCloseTo(10.35, 0);
  expect(metrics(1).overshootPct).toBeCloseTo(23.3, 0);
});

it('page 5: overshoot with dead time', () => {
  const metrics = (kp: number) => run('modelis-aizkave', { kp }).metrics;
  expect(metrics(1.3).overshootPct).toBeCloseTo(9.7, 1);
  expect(metrics(1.4).overshootPct).toBeCloseTo(12.2, 1);
  expect(Math.round(metrics(2).overshootPct)).toBe(29);
  expect(Math.round(metrics(3).overshootPct)).toBe(60);
  expect(metrics(5).settlingTime2pct).toBeNull();
});
