import { expect, it } from 'vitest';
import { calculator, checkCalculator, type CalculatorConfig } from './definition.ts';

const config = calculator.preset.config as unknown as CalculatorConfig;
const messages = (formula: string) =>
  checkCalculator({ ...config, formula }).map(({ message }) => message);

it('accepts the formula that a new block starts with', () => {
  expect(messages(config.formula)).toEqual([]);
});

it('names the missing variables together with the unused ones', () => {
  expect(messages('U^2 / R')).toEqual([
    'formulā ir "U", bet tāda mainīgā nav',
    'formulā ir "R", bet tāda mainīgā nav',
    'mainīgais "p" formulā nav lietots',
    'mainīgais "D" formulā nav lietots',
  ]);
});
