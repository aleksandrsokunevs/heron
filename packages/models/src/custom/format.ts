// The model file: a model that a teacher, the community or an AI describes without any code.
// Formulas use the language of the calculator, so a file can only calculate, never run anything.
import * as z from 'zod';
import { NAME_PATTERN } from '../calculator/definition.ts';
import { createTranslator } from '../i18n.ts';

z.config({ jitless: true });

const t = createTranslator({
  empty: 'nedrīkst būt tukšs',
  name: 'drīkst saturēt burtus, ciparus un apakšrakstu aiz "_" (piem., U_1)',
  id: 'tikai mazie latīņu burti, cipari un "-" (piem., gaisa-paterins)',
  count: 'vajag {min}–{max}',
  long: 'ne garāks par {max} zīmēm',
});

export const FORMAT = 'heron-model';
export const FORMAT_VERSION = 1;
export const MODEL_AREAS = ['control', 'pneumatics', 'electronics', 'mechanics', 'common'] as const;

export const LIMITS = {
  params: 8,
  values: 12,
  states: 4,
  curves: 6,
  view: 4,
  lines: 3,
  tests: 20,
  steps: [20, 1000],
} as const;

const text = (max: number) => z.string().trim().min(1, t('empty')).max(max, t('long', { max }));
const optionalText = (max: number) => z.string().trim().max(max, t('long', { max })).optional();
const name = z.string().regex(NAME_PATTERN, t('name'));
const formula = text(300);
const unit = z
  .string()
  .trim()
  .max(20, t('long', { max: 20 }));
const list = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z.array(item).min(min, t('count', { min, max })).max(max, t('count', { min, max }));

const param = z.strictObject({
  name,
  label: text(60),
  unit,
  value: z.number(),
  min: z.number(),
  max: z.number(),
  step: z.number().positive().optional(),
});

/** Calculated from parameters and the values before it. */
const value = z.strictObject({ name, label: text(60), unit, formula });

/** Changes in time by its rate; the rate may use everything. */
const state = z.strictObject({
  name,
  label: text(60),
  unit,
  initial: formula,
  rate: formula,
});

const simulation = z.strictObject({
  time: z.strictObject({
    unit: unit.default('s'),
    /** A formula; a bare number is in the unit of the time. */
    end: formula,
    steps: z.number().int().min(LIMITS.steps[0]).max(LIMITS.steps[1]).default(200),
  }),
  states: list(state, 1, LIMITS.states),
  /** Calculated at every moment from the time, the states and the curves before it. */
  curves: list(value, 0, LIMITS.curves).default([]),
});

const view = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('chart'), lines: list(name, 1, LIMITS.lines) }),
  z.strictObject({ type: z.literal('values'), show: list(name, 1, LIMITS.values) }),
]);

const test = z.strictObject({
  name: optionalText(120),
  /** Values of parameters that differ from their defaults. */
  params: z.record(z.string(), z.number()).default({}),
  /** Moment for states and curves, in the unit of the time. */
  at: z.number().nonnegative().optional(),
  /** Expected results in their units. */
  expect: z.record(z.string(), z.number()),
  /** Relative; 0.001 is 0.1 %. */
  tolerance: z.number().positive().max(0.5).default(0.001),
});

export const modelFileSchema = z.strictObject({
  format: z.literal(FORMAT),
  version: z.literal(FORMAT_VERSION),
  id: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, t('id'))
    .max(60),
  title: text(80),
  area: z.enum(MODEL_AREAS),
  /** For the teacher: what the model shows and when to use it. */
  summary: text(600),
  meta: z.strictObject({
    authors: list(text(120), 1, 10),
    license: text(60),
    origin: optionalText(300),
  }),
  params: list(param, 1, LIMITS.params),
  values: list(value, 0, LIMITS.values).default([]),
  simulation: simulation.optional(),
  view: list(view, 1, LIMITS.view),
  tests: list(test, 1, LIMITS.tests),
});

/** As written in a file; defaults may be left out. */
export type ModelFileInput = z.input<typeof modelFileSchema>;
/** With the defaults filled in. */
export type ModelFile = z.output<typeof modelFileSchema>;
export type ModelParam = ModelFile['params'][number];
export type ModelValue = ModelFile['values'][number];
export type ModelState = NonNullable<ModelFile['simulation']>['states'][number];
export type ModelView = ModelFile['view'][number];
export type ModelTest = ModelFile['tests'][number];
