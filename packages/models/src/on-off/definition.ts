import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ParamText } from '../params.ts';

const t = createTranslator({
  title: '2-pozīciju regulators',
  intro:
    'Modelis "on-off" rāda 2-pozīciju regulatoru ar histerēzi, piemēram, termostatu. Sildītājs ieslēdzas, kad temperatūra nokrīt līdz setpoint − hysteresis/2, un izslēdzas pie setpoint + hysteresis/2. Objekts ir pirmās kārtas ar aizkavi; heating ir, par cik grādiem sildītājs to spēj uzsildīt virs vides temperatūras. Rāda temperatūras svārstības, sildītāja darbību, slēgšanas biežumu un ieslēgtā laika daļu.',
  notes:
    'Lai regulators slēgtos, uzdevumam jābūt starp ambient un ambient + heating. Izvēlies tādu duration, lai redzētu vismaz 3 ciklus.',
});

export const ON_OFF_PARAMS = {
  setpoint: { default: 60, min: 0, max: 300, step: 1 },
  hysteresis: { default: 4, min: 0.5, max: 40, step: 0.5 },
  ambient: { default: 20, min: -20, max: 40, step: 1 },
  heating: { default: 100, min: 5, max: 400, step: 5 },
  tau: { default: 300, min: 10, max: 3600, step: 10 },
  deadTime: { default: 10, min: 0, max: 300, step: 1 },
  duration: { default: 900, min: 60, max: 14400, step: 60 },
} as const;

type OnOffParam = keyof typeof ON_OFF_PARAMS;

const TEXT: Record<OnOffParam, ParamText> = {
  setpoint: { label: 'Uzdevums', symbol: 'sp', unit: '°C' },
  hysteresis: { label: 'Histerēze', symbol: 'H', unit: 'K' },
  ambient: { label: 'Vides temperatūra', symbol: 'Tv', unit: '°C' },
  heating: { label: 'Sildītāja spēja virs vides temperatūras', symbol: 'ΔT', unit: 'K' },
  tau: { label: 'Objekta laika konstante', symbol: 'τ', unit: 's' },
  deadTime: { label: 'Aizkave', symbol: 'θ', unit: 's' },
  duration: { label: 'Simulācijas ilgums', symbol: 'T', unit: 's' },
};

export const onOffParams: ParamModel = {
  params: ON_OFF_PARAMS,
  choices: {},
  resolve: (input) => fillIn(ON_OFF_PARAMS, {}, input),
  text: (name) => TEXT[name as OnOffParam],
  active: () => Object.keys(ON_OFF_PARAMS),
};

export const onOff: ModelDefinition = {
  model: 'on-off',
  title: t('title'),
  area: 'control',
  paramsOf: () => onOffParams,
  preset: {
    config: {},
    locked: ['ambient', 'heating', 'tau', 'duration'],
    ranges: {
      setpoint: { min: 30, max: 100 },
      hysteresis: { max: 20 },
      deadTime: { max: 60 },
    },
  },
  describe: () => describeParams(t('intro'), onOffParams, t('notes')),
};
