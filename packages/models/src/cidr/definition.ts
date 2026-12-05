import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ParamText } from '../params.ts';

const t = createTranslator({
  title: 'Apakštīklu (CIDR) kalkulators',
  intro:
    'Modelis "cidr" rāda IPv4 apakštīklu: no adreses un prefiksa garuma (maskas) aprēķina tīkla un apraides adresi, pirmo un pēdējo mezgla adresi, mezglu skaitu un masku. Adrese, maska un tīkls ir parādīti arī bitos, un tīkla daļa ir atdalīta no mezgla daļas.',
  notes: 'Adresi veido četri okteti a.b.c.d. Ar /31 un /32 visas adreses ir mezgliem (RFC 3021).',
});

const octet = { default: undefined, min: 0, max: 255, step: 1 };

export const CIDR_PARAMS = {
  a: { ...octet, default: 192 },
  b: { ...octet, default: 168 },
  c: { ...octet, default: 10 },
  d: { ...octet, default: 37 },
  prefix: { default: 26, min: 0, max: 32, step: 1 },
} as const;

type CidrParam = keyof typeof CIDR_PARAMS;

const TEXT: Record<CidrParam, ParamText> = {
  a: { label: 'Adreses 1. oktets', symbol: 'a', unit: '' },
  b: { label: 'Adreses 2. oktets', symbol: 'b', unit: '' },
  c: { label: 'Adreses 3. oktets', symbol: 'c', unit: '' },
  d: { label: 'Adreses 4. oktets', symbol: 'd', unit: '' },
  prefix: { label: 'Prefikss (tīkla bitu skaits)', symbol: '/', unit: '' },
};

export const cidrParams: ParamModel = {
  params: CIDR_PARAMS,
  choices: {},
  resolve: (input) => fillIn(CIDR_PARAMS, {}, input),
  text: (name) => TEXT[name as CidrParam],
  active: () => Object.keys(CIDR_PARAMS),
};

export const cidr: ModelDefinition = {
  model: 'cidr',
  title: t('title'),
  area: 'it',
  paramsOf: () => cidrParams,
  preset: { config: {}, ranges: { prefix: { min: 8, max: 30 } } },
  describe: () => describeParams(t('intro'), cidrParams, t('notes')),
};
