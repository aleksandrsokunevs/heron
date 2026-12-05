import { calculator } from './calculator/definition.ts';
import { cidr } from './cidr/definition.ts';
import { osi } from './osi/definition.ts';
import { custom } from './custom/definition.ts';
import { cylinder } from './cylinder/definition.ts';
import { findError } from './find-error/definition.ts';
import { onOff } from './on-off/definition.ts';
import type { ModelDefinition, ParamRanges, ValuesInput } from './params.ts';
import { pidStep } from './pid/definition.ts';
import { rcRl } from './rc-rl/definition.ts';
import { resistors } from './resistors/definition.ts';
import { sequence } from './sequence/definition.ts';

/** Every model that a lesson can use; the key is the `model` of the block. */
export const MODELS = {
  'pid-step': pidStep,
  'on-off': onOff,
  cylinder,
  sequence,
  resistors,
  'rc-rl': rcRl,
  calculator,
  'find-error': findError,
  cidr,
  osi,
  custom,
} as const satisfies Record<string, ModelDefinition>;

export type ModelId = keyof typeof MODELS;
export const MODEL_IDS = Object.keys(MODELS) as ModelId[];

/** What a block adds to its model; not every model uses all of it. */
export type ModelSettings = {
  config: ValuesInput;
  locked?: readonly string[] | undefined;
  ranges?: ParamRanges | undefined;
};

/** The settings of any model in one form, for code that treats all models alike. */
export const settingsOf = (block: { config: object }): ModelSettings =>
  block as unknown as ModelSettings;

export * from './params.ts';
