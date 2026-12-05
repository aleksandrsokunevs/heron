import type { ModelFileInput } from './format.ts';

/** A complete model that passes its own tests; the prompt shows it as the pattern. */
export const EXAMPLE_MODEL: ModelFileInput = {
  format: 'heron-model',
  version: 1,
  id: 'rc-uzlade',
  title: 'Kondensatora uzlāde',
  area: 'electronics',
  summary:
    'Kondensators uzlādējas caur rezistoru. Skolēns redz, ka laika konstante τ = R·C nosaka, cik ātri spriegums tuvojas avota spriegumam.',
  meta: { authors: ['Heron'], license: 'CC-BY-SA-4.0', origin: 'Heron paraugs' },
  params: [
    { name: 'U', label: 'Avota spriegums', unit: 'V', value: 12, min: 1, max: 24, step: 0.5 },
    { name: 'R', label: 'Pretestība', unit: 'kΩ', value: 10, min: 1, max: 100, step: 1 },
    { name: 'C', label: 'Kapacitāte', unit: 'µF', value: 100, min: 10, max: 1000, step: 10 },
  ],
  values: [{ name: 'tau', label: 'Laika konstante', unit: 's', formula: 'R * C' }],
  simulation: {
    time: { unit: 's', end: '5 * tau', steps: 200 },
    states: [{ name: 'u', label: 'Spriegums', unit: 'V', initial: '0', rate: '(U - u) / (R * C)' }],
    curves: [{ name: 'i', label: 'Strāva', unit: 'mA', formula: '(U - u) / R' }],
  },
  view: [
    { type: 'chart', lines: ['u', 'U'] },
    { type: 'values', show: ['tau'] },
  ],
  tests: [
    { name: 'τ = R·C', expect: { tau: 1 } },
    { name: 'Pēc τ spriegums ir 63,2 % no U', at: 1, expect: { u: 7.5854 }, tolerance: 0.001 },
    { name: 'Sākumā strāva ir U/R', params: { R: 20 }, at: 0, expect: { u: 0, i: 0.6 } },
  ],
};
