import { t } from '../messages.ts';

/**
 * Buttons of the formula editor. In `insert`, "#@" is what is selected or before the cursor, "#0"
 * what is selected and "#?" an empty place to fill in.
 */
export type FormulaPart = { show: string; name: string; insert: string };

const symbol = (show: string, name: string, insert = show): FormulaPart => ({ show, name, insert });

export const FORMULA_PARTS: readonly FormulaPart[] = [
  { show: '\\frac{a}{b}', name: t('formula.fraction'), insert: '\\frac{#@}{#?}' },
  { show: 'x^{n}', name: t('formula.power'), insert: '#@^{#?}' },
  { show: 'x_{n}', name: t('formula.index'), insert: '#@_{#?}' },
  { show: '\\sqrt{x}', name: t('formula.root'), insert: '\\sqrt{#0}' },
  { show: '(x)', name: t('formula.brackets'), insert: '\\left(#0\\right)' },
  { show: '\\int', name: t('formula.integral'), insert: '\\int_{#?}^{#?}' },
  { show: '\\sum', name: t('formula.sum'), insert: '\\sum_{#?}^{#?}' },
  { show: '\\frac{dy}{dt}', name: t('formula.derivative'), insert: '\\frac{d#?}{dt}' },
  symbol('\\cdot', t('formula.times')),
  symbol('\\pm', t('formula.plusMinus')),
  symbol('\\approx', t('formula.approx')),
  symbol('\\le', t('formula.lessEqual')),
  symbol('\\ge', t('formula.greaterEqual')),
  symbol('\\Delta', 'delta'),
  symbol('\\tau', 'tau'),
  symbol('\\omega', 'omega'),
  symbol('\\varphi', 'fī'),
  symbol('\\alpha', 'alfa'),
  symbol('\\eta', 'eta'),
  symbol('\\pi', 'pī'),
  symbol('\\rho', 'ro'),
  symbol('\\mu', 'mī'),
  symbol('\\Omega', t('formula.ohm')),
  symbol('{}^\\circ', t('formula.degree'), '^{\\circ}'),
];
