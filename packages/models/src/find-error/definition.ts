import { createTranslator } from '../i18n.ts';
import type { ModelDefinition } from '../params.ts';
import type { Spot } from './check.ts';

const t = createTranslator({
  title: 'Atrodi kļūdu shēmā',
  describe:
    'Modelis "find-error" rāda shēmu, kurā skolēns ar klikšķi norāda kļūdas vietu un uzreiz saņem atbildi. Laukā "src" ir shēmas attēls (ieteicams SVG), laukā "alt" tās apraksts bez kļūdas nosaukšanas, laukā "question" uzdevums. Laukā "spots" katrai kļūdai ir vieta x un y procentos no attēla platuma un augstuma, radius procentos no platuma un explanation: kas nav pareizi un kā jābūt.',
});

export type FindErrorConfig = {
  src: string;
  alt: string;
  question?: string | undefined;
  spots: readonly Spot[];
};

export const MAX_SPOTS = 10;

export const findError: ModelDefinition = {
  model: 'find-error',
  title: t('title'),
  area: 'common',
  paramsOf: () => null,
  preset: { config: { src: '', alt: '', spots: [] } },
  describe: () => t('describe'),
};
