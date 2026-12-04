import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ParamText } from '../params.ts';
import { timeConstant, type RcRlConfig } from './simulate.ts';

const t = createTranslator({
  title: 'RC un RL uzlāde',
  intro:
    'Modelis "rc-rl" rāda kondensatora vai spoles pārejas procesu pēc sprieguma lēciena: spriegumu un strāvu laikā, laika konstanti τ = R·C vai τ = L/R, 63 % pēc τ un beigas pēc 5τ. Ar action "off" uzlādētais elements izlādējas caur to pašu rezistoru.',
  notes:
    'Slēgumā "rc" lieto resistance un capacitance, slēgumā "rl" lieto coilResistance un inductance. Bez duration tas ir 5 sākuma laika konstantes.',
});

export const RC_RL_PARAMS = {
  voltage: { default: 5, min: 0.1, max: 400, step: 0.1 },
  resistance: { default: 10, min: 0.1, max: 1000, step: 0.1 },
  capacitance: { default: 100, min: 0.1, max: 10000, step: 0.1 },
  coilResistance: { default: 10, min: 0.1, max: 1000, step: 0.1 },
  inductance: { default: 100, min: 0.1, max: 10000, step: 0.1 },
  /** Default depends on the time constant. */
  duration: { default: undefined, min: 0.01, max: 1_000_000, step: 0.01 },
} as const;

type RcRlParam = keyof typeof RC_RL_PARAMS;

export const RC_RL_CHOICES = {
  circuit: {
    label: 'Slēgums',
    options: { rc: 'RC: rezistors un kondensators', rl: 'RL: rezistors un spole' },
    free: false,
  },
  action: {
    label: 'Lēciens',
    options: { on: 'Pieslēdz avotu', off: 'Atslēdz avotu' },
    free: true,
  },
} as const;

const TEXT: Record<RcRlParam, ParamText> = {
  voltage: { label: 'Avota spriegums', symbol: 'U', unit: 'V' },
  resistance: { label: 'Pretestība', symbol: 'R', unit: 'kΩ' },
  capacitance: { label: 'Kapacitāte', symbol: 'C', unit: 'µF' },
  coilResistance: { label: 'Pretestība', symbol: 'R', unit: 'Ω' },
  inductance: { label: 'Induktivitāte', symbol: 'L', unit: 'mH' },
  duration: { label: 'Grafika ilgums', symbol: 'T', unit: 'ms' },
};

export const rcRlParams: ParamModel = {
  params: RC_RL_PARAMS,
  choices: RC_RL_CHOICES,
  resolve: (input) => {
    const values = fillIn(RC_RL_PARAMS, RC_RL_CHOICES, input);
    if (input['duration'] !== undefined) return values;
    const { min, max } = RC_RL_PARAMS.duration;
    const natural = 5 * timeConstant(values as RcRlConfig);
    return { ...values, duration: Math.min(max, Math.max(min, Number(natural.toPrecision(6)))) };
  },
  text: (name) => TEXT[name as RcRlParam],
  active: ({ circuit }) =>
    circuit === 'rc'
      ? ['voltage', 'resistance', 'capacitance', 'duration']
      : ['voltage', 'coilResistance', 'inductance', 'duration'],
};

export const rcRl: ModelDefinition = {
  model: 'rc-rl',
  title: t('title'),
  area: 'electronics',
  paramsOf: () => rcRlParams,
  preset: {
    config: { duration: 10000 },
    locked: ['duration'],
    ranges: {
      voltage: { min: 1, max: 24 },
      resistance: { min: 1, max: 50 },
      capacitance: { min: 10, max: 500 },
      coilResistance: { min: 1, max: 100 },
      inductance: { min: 10, max: 1000 },
    },
  },
  describe: () => describeParams(t('intro'), rcRlParams, t('notes')),
};
