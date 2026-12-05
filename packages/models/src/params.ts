// What all models with numeric parameters have in common. Nothing here depends on the browser.
import type { MODEL_AREAS } from './custom/limits.ts';

export type ParamSpec = {
  /** Undefined if it depends on other parameters. */
  default: number | undefined;
  min: number;
  max: number;
  /** Step of the slider. */
  step: number;
};
export type ParamText = { label: string; symbol: string; unit: string };

export type ParamRange = { min?: number | undefined; max?: number | undefined };
/** Narrower limits chosen by the lesson, so that the useful values fill the whole slider. */
export type ParamRanges<P extends string = string> = { [K in P]?: ParamRange | undefined };

export type Choice = {
  label: string;
  /** Value → text. The first one is the default. */
  options: Readonly<Record<string, string>>;
  /** The learner may change it too, unless the lesson locks it. */
  free: boolean;
};

/** Values of all parameters and choices. */
export type Values = Readonly<Record<string, number | string>>;
export type ValuesInput = Readonly<Record<string, unknown>>;

export function limitsOf(
  spec: ParamSpec,
  range: ParamRange | undefined,
): { min: number; max: number } {
  return { min: range?.min ?? spec.min, max: range?.max ?? spec.max };
}

/** The part of a model that sliders, the editor and the schema work with. */
export type ParamModel = {
  params: Readonly<Record<string, ParamSpec>>;
  choices: Readonly<Record<string, Choice>>;
  /** Fills in defaults. Assumes the values that are present are already validated. */
  resolve(input: ValuesInput): Values;
  text(name: string, values: Values): ParamText;
  /** Parameters that do anything with these values. */
  active(values: Values): readonly string[];
  /** A combination that makes no sense, and the parameter to blame. */
  conflict?(values: Values): { name: string; message: string } | undefined;
};

/** Defaults for parameters that are independent of each other, and the first option of choices. */
export function fillIn(
  params: Readonly<Record<string, ParamSpec>>,
  choices: Readonly<Record<string, Choice>>,
  input: ValuesInput,
): Values {
  const values: Record<string, number | string> = {};
  for (const [name, { options }] of Object.entries(choices)) {
    values[name] = (input[name] as string | undefined) ?? (Object.keys(options)[0] as string);
  }
  for (const [name, spec] of Object.entries(params)) {
    values[name] = (input[name] as number | undefined) ?? spec.default ?? spec.min;
  }
  return values;
}

/** Models that have neither sliders nor choices still have a definition. */
export type ModelArea = (typeof MODEL_AREAS)[number];

export type ModelDefinition = {
  model: string;
  title: string;
  area: ModelArea;
  /** Depends on the configuration where the lesson itself defines the variables. */
  paramsOf(config: ValuesInput): ParamModel | null;
  /** What a new block starts with. */
  preset: {
    config: ValuesInput;
    locked?: readonly string[];
    ranges?: ParamRanges;
  };
  /** Plain-text description for AI prompts. */
  describe(): string;
};
