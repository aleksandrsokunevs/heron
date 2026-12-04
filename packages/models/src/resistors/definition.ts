import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ParamText } from '../params.ts';

const t = createTranslator({
  title: 'Oma likums un dalītāji',
  intro:
    'Modelis "resistors" rāda līdzstrāvas ķēdi ar vienu vai diviem rezistoriem: shēmu un katra elementa spriegumu, strāvu un jaudu. Virknes slēgums ir sprieguma dalītājs, paralēlais slēgums ir strāvas dalītājs.',
  notes: 'Slēgumā "single" r2 neizmanto.',
});

export const RESISTOR_PARAMS = {
  voltage: { default: 12, min: 0.1, max: 400, step: 0.1 },
  r1: { default: 1000, min: 1, max: 1_000_000, step: 1 },
  r2: { default: 2000, min: 1, max: 1_000_000, step: 1 },
} as const;

type ResistorParam = keyof typeof RESISTOR_PARAMS;

export const RESISTOR_CHOICES = {
  circuit: {
    label: 'Slēgums',
    options: {
      single: 'Viens rezistors',
      series: 'Virknē (sprieguma dalītājs)',
      parallel: 'Paralēli (strāvas dalītājs)',
    },
    free: false,
  },
} as const;

const TEXT: Record<ResistorParam, ParamText> = {
  voltage: { label: 'Avota spriegums', symbol: 'U', unit: 'V' },
  r1: { label: 'Pirmā rezistora pretestība', symbol: 'R₁', unit: 'Ω' },
  r2: { label: 'Otrā rezistora pretestība', symbol: 'R₂', unit: 'Ω' },
};

export const resistorParams: ParamModel = {
  params: RESISTOR_PARAMS,
  choices: RESISTOR_CHOICES,
  resolve: (input) => fillIn(RESISTOR_PARAMS, RESISTOR_CHOICES, input),
  text: (name, { circuit }) =>
    circuit === 'single' && name === 'r1'
      ? { label: 'Pretestība', symbol: 'R', unit: 'Ω' }
      : TEXT[name as ResistorParam],
  active: ({ circuit }) => (circuit === 'single' ? ['voltage', 'r1'] : ['voltage', 'r1', 'r2']),
};

export const resistors: ModelDefinition = {
  model: 'resistors',
  title: t('title'),
  area: 'electronics',
  paramsOf: () => resistorParams,
  preset: {
    config: { circuit: 'series' },
    ranges: {
      voltage: { min: 1, max: 24 },
      r1: { min: 100, max: 5000 },
      r2: { min: 100, max: 5000 },
    },
  },
  describe: () => describeParams(t('intro'), resistorParams, t('notes')),
};
