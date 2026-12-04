import { calculate, type CalculatorConfig } from '@heron/models/calculator';
import { simulateCylinder, type CylinderConfig } from '@heron/models/cylinder';
import { MODELS, settingsOf, type ValuesInput } from '@heron/models';
import { rcRlAt, timeConstant, type RcRlConfig } from '@heron/models/rc-rl';
import { planSequence, stopAt } from '@heron/models/sequence';
import { validateLesson, type Block } from '@heron/schema';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullSlides } from './slide-size.ts';

// Every number stated in the example lessons must agree with the models.
const folder = new URL('../../../examples/', import.meta.url);

function open(name: string) {
  const result = validateLesson(JSON.parse(readFileSync(new URL(name, folder), 'utf8')));
  return result.ok ? result.lesson : expect.fail(JSON.stringify(result.issues));
}

/** Values of a model after a change that the learner is able to make. */
function valuesOf(name: string, id: string, change: ValuesInput = {}) {
  const block = open(name)
    .pages.flatMap((p): Block[] => p.blocks)
    .find((b) => b.id === id);
  if (block?.type !== 'model') throw new Error(`No model ${id}`);
  const { config, locked = [], ranges = {} } = settingsOf(block);
  for (const [param, value] of Object.entries(change)) {
    expect(locked).not.toContain(param);
    const { min = -Infinity, max = Infinity } = ranges[param] ?? {};
    if (typeof value === 'number') expect(value >= min && value <= max).toBe(true);
  }
  const values = MODELS[block.model].paramsOf(config)?.resolve(config);
  return { config, values: { ...values, ...change } };
}

it.each(readdirSync(folder).filter((name) => name.endsWith('.json')))(
  '%s is valid and its slides are not too full',
  (name) => expect(fullSlides(open(name))).toEqual([]),
);

describe('pneimatikas-pamati', () => {
  const lesson = 'pneimatikas-pamati.json';

  it('force of a 25 mm and a 50 mm cylinder', () => {
    const force = (D: number) => {
      const { config, values } = valuesOf(lesson, 'modelis-speks', { D });
      return calculate(config as CalculatorConfig, values)?.value;
    };
    expect(force(25)).toBeCloseTo(295, -0.5);
    expect(force(50)).toBeCloseTo(1178, 0);
  });

  it('half the throttle doubles the time and keeps the force', () => {
    const run = (change: ValuesInput) =>
      simulateCylinder(valuesOf(lesson, 'modelis-atrums', change).values as CylinderConfig);
    const [open, half] = [run({ throttle: 4 }), run({ throttle: 2 })];
    expect((half.time as number) / (open.time as number)).toBeCloseTo(2, 2);
    expect(open.time).toBeGreaterThan(0.5);
    expect([open.force, half.force].map(Math.round)).toEqual([483, 483]);
    expect(Math.round(run({ direction: 'retract' }).force)).toBe(415);
  });

  it('a failed b1 stops the sequence before step 3', () => {
    const { config } = valuesOf(lesson, 'modelis-seciba');
    const result = planSequence(config['sequence'] as string[]);
    expect(result.ok && stopAt(result.plan, 0, ['b1'])).toBe(2);
  });
});

describe('rc-kedes', () => {
  const at = (id: string, change: ValuesInput = {}) => {
    const cfg = valuesOf('rc-kedes.json', id, change).values as RcRlConfig;
    const tau = timeConstant(cfg);
    return { tau, ...rcRlAt(cfg, tau), end: rcRlAt(cfg, 5 * tau) };
  };

  it('charging', () => {
    expect(at('modelis-uzlade')).toMatchObject({ tau: 1000 });
    expect(at('modelis-uzlade').voltage).toBeCloseTo(7.6, 1);
    expect(at('modelis-uzlade').end.voltage / 12).toBeGreaterThan(0.99);
    expect(at('modelis-uzlade', { capacitance: 200 }).tau).toBe(2000);
    const off = at('modelis-uzlade', { action: 'off' });
    expect(off.voltage / 12).toBeCloseTo(0.37, 2);
    expect(off.current).toBeLessThan(0);
  });

  it('coil', () => {
    expect(at('modelis-spole').tau).toBe(20);
    expect(at('modelis-spole').end.current / 600).toBeGreaterThan(0.99);
    expect(at('modelis-spole', { action: 'off' }).voltage).toBeLessThan(0);
  });
});
