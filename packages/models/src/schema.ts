import { z } from 'zod';
import {
  checkCalculator,
  MAX_VARIABLES,
  NAME_PATTERN,
  type CalculatorConfig,
} from './calculator/definition.ts';
import { checkModelFile } from './custom/check.ts';
import { CYLINDER_CHOICES, CYLINDER_PARAMS } from './cylinder/definition.ts';
import { MAX_SPOTS } from './find-error/definition.ts';
import { createTranslator, formatNumber } from './i18n.ts';
import { ON_OFF_PARAMS } from './on-off/definition.ts';
import { PID_PARAMS } from './pid/config.ts';
import { PID_CHOICES } from './pid/definition.ts';
import { RC_RL_CHOICES, RC_RL_PARAMS } from './rc-rl/definition.ts';
import { limitsOf, MODELS, type ModelId, type ParamRanges, type ParamSpec } from './registry.ts';
import { RESISTOR_CHOICES, RESISTOR_PARAMS } from './resistors/definition.ts';
import { CIDR_PARAMS } from './cidr/definition.ts';
import { MAX_MESSAGE, OSI_CHOICES, OSI_PARAMS } from './osi/definition.ts';
import { checkSequence, MAX_STEPS, SEQUENCE_PARAMS } from './sequence/definition.ts';

// Zod can compile schemas with eval, and tests for it. The security policy of the site forbids eval.
z.config({ jitless: true });

const t = createTranslator({
  range: 'jābūt {min}–{max}',
  rangeOrder: 'min jābūt mazākam par max',
  outside: 'sākuma vērtība {value} ir ārpus slīdņa robežām {min}–{max}',
  empty: 'nedrīkst būt tukšs',
  steps: 'vajag 2–{max} soļus',
  variables: 'vajag 1–{max} mainīgos',
  name: 'drīkst saturēt burtus, ciparus un apakšrakstu aiz "_" (piem., U_1)',
  step: 'jābūt lielākam par 0',
  spots: 'attēlā vēl nav atzīmēta kļūda',
  tooManySpots: 'nedrīkst būt vairāk par {max} kļūdām',
  noParam: 'modelim nav parametra "{name}"',
  message: 'ne vairāk par {max} zīmēm',
});

const text = z.string().trim().min(1, t('empty'));

type Specs = Readonly<Record<string, ParamSpec>>;
type Options = Readonly<
  Record<string, { options: Readonly<Record<string, string>>; free: boolean }>
>;
type NumberField = z.ZodOptional<z.ZodNumber>;

const number = ({ min, max }: ParamSpec): NumberField => {
  const message = t('range', { min: formatNumber(min), max: formatNumber(max) });
  return z.number().min(min, message).max(max, message).optional();
};

const mapObject = <T extends object, R>(source: T, map: (value: T[keyof T], key: string) => R) =>
  Object.fromEntries(Object.entries(source).map(([key, value]) => [key, map(value, key)])) as {
    [K in keyof T]: R;
  };

const range = (spec: ParamSpec) =>
  z
    .strictObject({ min: number(spec), max: number(spec) })
    .superRefine((value, ctx) => {
      const { min, max } = limitsOf(spec, value);
      if (min >= max) ctx.addIssue({ code: 'custom', message: t('rangeOrder') });
    })
    .optional();

/** Fields of a block whose model has fixed parameters. */
function paramFields<P extends Specs, C extends Options>(params: P, choices: C) {
  // Only what the learner can change at all can be locked.
  const free = Object.keys(choices).filter((name) => choices[name]?.free);
  const names = [...Object.keys(params), ...free] as (string & (keyof P | keyof C))[];
  type ChoiceFields = { [K in keyof C]: z.ZodOptional<z.ZodEnum<EnumOf<C[K]['options']>>> };
  const choiceFields = mapObject(choices, ({ options }) =>
    z.enum(Object.keys(options)).optional(),
  ) as unknown as ChoiceFields;
  return {
    config: { ...choiceFields, ...mapObject(params, number) },
    locked: z.array(z.enum(names)).optional(),
    /** Narrower slider limits for this lesson. */
    ranges: z.strictObject(mapObject(params, range)).optional(),
  };
}
type EnumOf<O> = { [K in keyof O & string]: K };

const pid = paramFields(PID_PARAMS, PID_CHOICES);
const onOff = paramFields(ON_OFF_PARAMS, {});
const cylinder = paramFields(CYLINDER_PARAMS, CYLINDER_CHOICES);
const resistors = paramFields(RESISTOR_PARAMS, RESISTOR_CHOICES);
const rcRl = paramFields(RC_RL_PARAMS, RC_RL_CHOICES);
const sequence = paramFields(SEQUENCE_PARAMS, {});
const cidr = paramFields(CIDR_PARAMS, {});
const osi = paramFields(OSI_PARAMS, OSI_CHOICES);

const percent = z
  .number()
  .min(0, t('range', { min: 0, max: 100 }))
  .max(100, t('range', { min: 0, max: 100 }));

/** Fields that the block of each model adds to the common ones. */
export const modelFields = {
  'pid-step': { ...pid, config: z.strictObject(pid.config) },
  'on-off': { ...onOff, config: z.strictObject(onOff.config) },
  cylinder: { ...cylinder, config: z.strictObject(cylinder.config) },
  resistors: { ...resistors, config: z.strictObject(resistors.config) },
  'rc-rl': { ...rcRl, config: z.strictObject(rcRl.config) },
  cidr: { ...cidr, config: z.strictObject(cidr.config) },
  osi: {
    ...osi,
    config: z.strictObject({
      /** The text that is sent. */
      message: text.max(MAX_MESSAGE, t('message', { max: MAX_MESSAGE })).optional(),
      ...osi.config,
    }),
  },
  sequence: {
    ...sequence,
    config: z.strictObject({
      /** Moves of each step, such as "A+" or "A+B-". */
      sequence: z
        .array(z.string())
        .min(2, t('steps', { max: MAX_STEPS }))
        .max(MAX_STEPS, t('steps', { max: MAX_STEPS }))
        .optional(),
      /** Limit switches that do not work at the start. */
      failed: z.array(z.string()).optional(),
      ...sequence.config,
    }),
  },
  calculator: {
    config: z.strictObject({
      formula: text,
      result: z.strictObject({
        symbol: text.regex(NAME_PATTERN, t('name')),
        label: z.string(),
        unit: z.string(),
      }),
      variables: z
        .array(
          z.strictObject({
            name: text.regex(NAME_PATTERN, t('name')),
            label: z.string(),
            unit: z.string(),
            value: z.number(),
            min: z.number(),
            max: z.number(),
            step: z.number().positive(t('step')).optional(),
          }),
        )
        .min(1, t('variables', { max: MAX_VARIABLES }))
        .max(MAX_VARIABLES, t('variables', { max: MAX_VARIABLES })),
    }),
    /** Names of variables. */
    locked: z.array(z.string()).optional(),
  },
  'find-error': {
    config: z.strictObject({
      src: text,
      /** For those who cannot see the drawing; must not give the mistake away. */
      alt: text,
      question: text.optional(),
      /** Places of the mistakes in % of the image; the radius in % of its width. */
      spots: z
        .array(
          z.strictObject({
            x: percent,
            y: percent,
            radius: z
              .number()
              .min(1, t('range', { min: 1, max: 30 }))
              .max(30, t('range', { min: 1, max: 30 })),
            explanation: text,
          }),
        )
        .min(1, t('spots'))
        .max(MAX_SPOTS, t('tooManySpots', { max: MAX_SPOTS })),
    }),
  },
  custom: {
    config: z
      .object({
        /** The whole model file, as in the library of models; checked by `checkModel`. */
        model: z.record(z.string(), z.unknown()),
      })
      .catchall(z.number()),
    /** Names of parameters. */
    locked: z.array(z.string()).optional(),
    /** Narrower slider limits; checked against the parameters of the file. */
    ranges: z
      .record(
        z.string(),
        z.strictObject({ min: z.number().optional(), max: z.number().optional() }).optional(),
      )
      .optional(),
  },
} as const satisfies Record<ModelId, object>;

type Problem = { path: (string | number)[]; message: string };
type CheckedBlock = {
  config: object;
  locked?: readonly string[] | undefined;
  ranges?: object | undefined;
};

/** Problems between fields: combinations, unreachable initial values and the models' own checks. */
export function checkModel(model: ModelId, block: CheckedBlock): Problem[] {
  const inConfig = ({
    path,
    message,
  }: {
    path: string | (string | number)[];
    message: string;
  }) => ({
    path: ['config', ...[path].flat()],
    message,
  });
  if (model === 'calculator')
    return checkCalculator(block.config as CalculatorConfig).map(inConfig);
  const own =
    model === 'sequence'
      ? checkSequence(block.config).map(inConfig)
      : model === 'custom'
        ? checkCustom(block)
        : [];

  const params = MODELS[model].paramsOf(block.config as Record<string, unknown>);
  if (!params) return own;
  const values = params.resolve(block.config as Record<string, unknown>);
  const conflict = params.conflict?.(values);
  if (conflict) own.push(inConfig({ path: conflict.name, message: conflict.message }));
  // The initial values, including defaults, must be reachable with the narrowed sliders.
  for (const [name, limits] of Object.entries((block.ranges ?? {}) as ParamRanges)) {
    const spec = params.params[name];
    // Fixed models know their names already; a model file may not have this one.
    if (!spec) {
      own.push({ path: ['ranges', name], message: t('noParam', { name }) });
      continue;
    }
    const { min, max } = limitsOf(spec, limits);
    const value = values[name] as number;
    if (model === 'custom' && limits && min >= max) {
      own.push({ path: ['ranges', name], message: t('rangeOrder') });
      continue;
    }
    if (!limits || min >= max || (value >= min && value <= max)) continue;
    const shown = { value: formatNumber(value), min: formatNumber(min), max: formatNumber(max) };
    own.push({ path: ['ranges', name], message: t('outside', shown) });
  }
  return own;
}

/** The file has to pass its own tests, and the initial values have to be its parameters. */
function checkCustom(block: CheckedBlock): Problem[] {
  const config = block.config as Record<string, unknown>;
  const check = checkModelFile(config['model']);
  const problems = check.ok
    ? []
    : check.problems.map(({ path, message }) => ({ path: ['config', 'model', ...path], message }));
  if (!check.file) return problems;
  const { params } = check.file;
  for (const [name, value] of Object.entries(config)) {
    if (name === 'model') continue;
    const param = params.find((p) => p.name === name);
    if (!param) problems.push({ path: ['config', name], message: t('noParam', { name }) });
    else if ((value as number) < param.min || (value as number) > param.max) {
      const limits = { min: formatNumber(param.min, 4), max: formatNumber(param.max, 4) };
      problems.push({ path: ['config', name], message: t('range', limits) });
    }
  }
  (block.locked ?? []).forEach((name, i) => {
    if (!params.some((p) => p.name === name)) {
      problems.push({ path: ['locked', i], message: t('noParam', { name }) });
    }
  });
  return problems;
}
