import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ParamText } from '../params.ts';

const t = createTranslator({
  title: 'Cilindra spēks un ātrums',
  intro:
    'Modelis "cylinder" rāda divpusējas darbības pneimatisko cilindru: spēku F = p·A, spēku pēc berzes zudumiem, kustības ātrumu un gājiena laiku. Ātrumu aprēķina vienmērīgai kustībai no gaisa caurplūdes caur vārstu un izplūdes droseli (ISO 6358). Ieskrējiens, caurules un bremzēšana gala stāvoklī nav ievērota.',
  notes: 'Kāta diametram jābūt mazākam par virzuļa diametru.',
  conflict: 'kātam jābūt tievākam par virzuli',
});

export const CYLINDER_PARAMS = {
  pressure: { default: 6, min: 0.5, max: 10, step: 0.1 },
  piston: { default: 32, min: 8, max: 200, step: 1 },
  rod: { default: 12, min: 3, max: 60, step: 1 },
  stroke: { default: 100, min: 5, max: 1000, step: 5 },
  valve: { default: 4, min: 1, max: 15, step: 0.5 },
  throttle: { default: 20, min: 1, max: 100, step: 1 },
  load: { default: 50, min: 0, max: 30000, step: 10 },
  friction: { default: 10, min: 0, max: 50, step: 1 },
} as const;

type CylinderParam = keyof typeof CYLINDER_PARAMS;

export const CYLINDER_CHOICES = {
  direction: {
    label: 'Kustība',
    options: { extend: 'Izbīdīšana', retract: 'Ievilkšana' },
    free: true,
  },
} as const;

const TEXT: Record<CylinderParam, ParamText> = {
  pressure: { label: 'Darba spiediens (virs atmosfēras)', symbol: 'p', unit: 'bar' },
  piston: { label: 'Virzuļa diametrs', symbol: 'D', unit: 'mm' },
  rod: { label: 'Kāta diametrs', symbol: 'd', unit: 'mm' },
  stroke: { label: 'Gājiens', symbol: 's', unit: 'mm' },
  valve: { label: 'Vārsta diametrs', symbol: 'DN', unit: 'mm' },
  throttle: { label: 'Izplūdes droseles atvērums', symbol: 'a', unit: '%' },
  load: { label: 'Slodze pret kustību', symbol: 'Fs', unit: 'N' },
  friction: { label: 'Berzes zudumi', symbol: 'Fb', unit: '%' },
};

export const cylinderParams: ParamModel = {
  params: CYLINDER_PARAMS,
  choices: CYLINDER_CHOICES,
  resolve: (input) => fillIn(CYLINDER_PARAMS, CYLINDER_CHOICES, input),
  text: (name) => TEXT[name as CylinderParam],
  active: () => Object.keys(CYLINDER_PARAMS),
  conflict: ({ rod, piston }) =>
    (rod as number) >= (piston as number) ? { name: 'rod', message: t('conflict') } : undefined,
};

export const cylinder: ModelDefinition = {
  model: 'cylinder',
  title: t('title'),
  area: 'pneumatics',
  paramsOf: () => cylinderParams,
  preset: {
    config: {},
    locked: ['rod', 'stroke', 'load', 'friction'],
    ranges: {
      pressure: { min: 1 },
      piston: { min: 16, max: 100 },
      valve: { max: 8 },
    },
  },
  describe: () => describeParams(t('intro'), cylinderParams, t('notes')),
};
