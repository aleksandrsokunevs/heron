// The formula as MathML, which browsers draw themselves.
import { mathml } from 'lit';
import type { Expression } from './expression.ts';

const strength = (e: Expression): number => {
  if (e.type === 'negate') return 1;
  if (e.type !== 'binary') return 4;
  return { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[e.operator];
};

/** "U_1" → U with a subscript. */
export function renderSymbol(name: string) {
  if (name === 'pi') return mathml`<mi>π</mi>`;
  const [base, index] = name.split('_');
  return index
    ? mathml`<msub><mi>${base}</mi><mi class="upright">${index}</mi></msub>`
    : mathml`<mi>${base}</mi>`;
}

/** `symbol` draws a name: either as a letter or as its value with the unit. */
export function renderFormula(
  e: Expression,
  symbol: (name: string) => { content: unknown; compound: boolean },
): unknown {
  const draw = (inner: Expression) => renderFormula(inner, symbol);
  const bracket = (content: unknown) => mathml`<mrow><mo>(</mo>${content}<mo>)</mo></mrow>`;
  const within = (inner: Expression, least: number) =>
    strength(inner) < least ? bracket(draw(inner)) : draw(inner);

  switch (e.type) {
    case 'number':
      return mathml`<mn>${String(e.value).replace('.', ',')}</mn>`;
    case 'name':
      return symbol(e.name).content;
    case 'negate':
      return mathml`<mrow><mo>−</mo>${within(e.value, 2)}</mrow>`;
    case 'call': {
      const [first, second] = e.args as [Expression, Expression | undefined];
      if (e.name === 'sqrt') return mathml`<msqrt>${draw(first)}</msqrt>`;
      if (e.name === 'abs') return mathml`<mrow><mo>|</mo>${draw(first)}<mo>|</mo></mrow>`;
      const inside = second ? mathml`${draw(first)}<mo>;</mo>${draw(second)}` : draw(first);
      return mathml`<mrow><mi class="upright">${e.name}</mi>${bracket(inside)}</mrow>`;
    }
    case 'binary': {
      const { left, right, operator } = e;
      if (operator === '/') return mathml`<mfrac>${row(draw(left))}${row(draw(right))}</mfrac>`;
      if (operator === '^') {
        const compound = left.type === 'name' && symbol(left.name).compound;
        // A fraction or another power as the base must be in brackets too.
        const base = compound || strength(left) < 4 ? bracket(draw(left)) : draw(left);
        return mathml`<msup>${row(base)}${row(draw(right))}</msup>`;
      }
      if (operator === '*') {
        return mathml`<mrow>${within(left, 2)}<mo>·</mo>${within(right, 2)}</mrow>`;
      }
      const sign = operator === '-' ? '−' : '+';
      const next = operator === '-' || right.type === 'negate' ? within(right, 2) : draw(right);
      return mathml`<mrow>${draw(left)}<mo>${sign}</mo>${next}</mrow>`;
    }
  }
}

const row = (content: unknown) => mathml`<mrow>${content}</mrow>`;
