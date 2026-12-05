// Plain numbers and names of the model file, without the schema, so the player stays small.

export const FORMAT = 'heron-model';
export const FORMAT_VERSION = 1;
export const MODEL_AREAS = [
  'control',
  'pneumatics',
  'electronics',
  'mechanics',
  'it',
  'common',
] as const;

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
