import katex from 'katex';
import { expect, it } from 'vitest';
import { FORMULA_PARTS } from './formula-parts.ts';
import { toKatex } from './latex.ts';

it('turns commands of MathLive into LaTeX that the player can show', () => {
  expect(toKatex('\\int_0^{t}e\\left(s\\right)\\differentialD s')).toBe(
    '\\int_0^{t}e\\left(s\\right)d s',
  );
  expect(toKatex('\\exponentialE^{-\\frac{t}{\\tau}}')).toBe('e ^{-\\frac{t}{\\tau}}');
  expect(toKatex('\\frac{\\placeholder{}}{2}')).toBe('\\frac{{}}{2}');
});

it('offers only parts that the player can show', () => {
  for (const { insert } of FORMULA_PARTS) {
    const latex = toKatex(insert.replace(/#[@?0]/g, 'x'));
    expect(() =>
      katex.renderToString(latex, { throwOnError: true, strict: 'error' }),
    ).not.toThrow();
  }
});
