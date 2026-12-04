import { describeParams } from '../describe.ts';
import type { ModelDefinition, ParamModel } from '../params.ts';
import { PID_PARAM_NAMES, PID_PARAMS, resolvePidConfig, type PidParam } from './config.ts';
import { PARAM_TEXT, t } from './messages.ts';

/** Without a regulator these are the only parameters that do anything. */
const OPEN_PARAMS: readonly PidParam[] = ['plantGain', 'tau', 'deadTime', 'setpoint', 'duration'];

export const PID_CHOICES = {
  mode: {
    label: t('mode'),
    options: { closed: t('mode.closed'), open: t('mode.open') },
    free: false,
  },
} as const;

export const pidParams: ParamModel = {
  params: PID_PARAMS,
  choices: PID_CHOICES,
  resolve: (input) => resolvePidConfig(input),
  text: (name, { mode }) => {
    const { symbol, unit } = PARAM_TEXT[name as PidParam];
    return mode === 'open' && name === 'setpoint'
      ? { label: t('param.input'), symbol: 'u', unit }
      : { label: t(`param.${name as PidParam}`), symbol, unit };
  },
  active: ({ mode }) => (mode === 'open' ? OPEN_PARAMS : PID_PARAM_NAMES),
  conflict: ({ uMin, uMax }) =>
    (uMin as number) >= (uMax as number) ? { name: 'uMax', message: t('conflict') } : undefined,
};

export const pidStep: ModelDefinition = {
  model: 'pid-step',
  title: t('title'),
  area: 'control',
  paramsOf: () => pidParams,
  preset: {
    config: {},
    // Shown as fixed values, so that a new model starts with a few useful sliders.
    locked: ['plantGain', 'tau', 'deadTime', 'setpoint', 'uMin', 'uMax', 'duration'],
    ranges: { kp: { max: 10 }, ki: { max: 2 }, kd: { max: 10 } },
  },
  describe: () => describeParams(t('describe.intro'), pidParams, t('describe.notes')),
};
