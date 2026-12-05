// A small formula language instead of `eval`, which lessons and their AI authors must never reach.
import { addPowers, isPlain, NO_DIMENSION, sameDimension, type Dimension } from './units.ts';

export type Expression =
  | { type: 'number'; value: number }
  | { type: 'name'; name: string }
  | { type: 'negate'; value: Expression }
  | { type: 'binary'; operator: '+' | '-' | '*' | '/' | '^'; left: Expression; right: Expression }
  | { type: 'call'; name: FunctionName; args: Expression[] };

export type Quantity = { value: number; dimension: Dimension };

export const FUNCTIONS = [
  'sqrt',
  'sin',
  'cos',
  'tan',
  'exp',
  'ln',
  'log',
  'abs',
  'min',
  'max',
  'step',
] as const;
export type FunctionName = (typeof FUNCTIONS)[number];
/** Number of arguments; the rest take one. */
const ARITY: Partial<Record<FunctionName, number>> = { min: 2, max: 2 };

export const CONSTANTS: Readonly<Record<string, number>> = { pi: Math.PI };

export type FormulaProblem =
  | { kind: 'syntax'; at: number }
  | { kind: 'unknown'; name: string }
  /** Adding metres to seconds, or the sine of a length. */
  | { kind: 'units' };

export class FormulaError extends Error {
  readonly problem: FormulaProblem;
  constructor(problem: FormulaProblem) {
    super(problem.kind);
    this.problem = problem;
  }
}

type Token = { text: string; at: number };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\s+|\d+(?:[.,]\d+)?(?:e[+-]?\d+)?|[\p{L}][\p{L}\p{N}_]*|[-+*/^();,]/uy;
  const text = source.replace(/[·×⋅]/g, '*').replace(/[−–]/g, '-').replace(/π/g, 'pi');
  while (pattern.lastIndex < text.length) {
    const at = pattern.lastIndex;
    const match = pattern.exec(text);
    if (!match) throw new FormulaError({ kind: 'syntax', at });
    if (match[0].trim()) tokens.push({ text: match[0], at });
  }
  return tokens;
}

/** Deeper formulas are a mistake, and would only overflow the stack. */
const MAX_DEPTH = 100;

export function parseFormula(source: string): Expression {
  const tokens = tokenize(source);
  let index = 0;
  let depth = 0;
  const peek = () => tokens[index]?.text;
  const fail = (): never => {
    throw new FormulaError({ kind: 'syntax', at: tokens[index]?.at ?? source.length });
  };
  const take = (text: string) => (peek() === text ? index++ : fail());

  const sum = (): Expression => {
    if (++depth > MAX_DEPTH) fail();
    let left = product();
    for (let op = peek(); op === '+' || op === '-'; op = peek()) {
      index++;
      left = { type: 'binary', operator: op, left, right: product() };
    }
    depth--;
    return left;
  };
  const product = (): Expression => {
    let left = signed();
    for (let op = peek(); op === '*' || op === '/'; op = peek()) {
      index++;
      left = { type: 'binary', operator: op, left, right: signed() };
    }
    return left;
  };
  const signed = (): Expression => {
    if (++depth > MAX_DEPTH) fail();
    let result: Expression;
    if (peek() === '-') {
      index++;
      result = { type: 'negate', value: signed() };
    } else result = power();
    depth--;
    return result;
  };
  const power = (): Expression => {
    const left = atom();
    if (peek() !== '^') return left;
    index++;
    return { type: 'binary', operator: '^', left, right: signed() };
  };
  const atom = (): Expression => {
    const text = peek() ?? fail();
    if (/^\d/.test(text)) {
      index++;
      return { type: 'number', value: Number(text.replace(',', '.')) };
    }
    if (text === '(') {
      index++;
      const inner = sum();
      take(')');
      return inner;
    }
    if (!/^\p{L}/u.test(text)) return fail();
    index++;
    if (peek() !== '(') return { type: 'name', name: text };
    const name = FUNCTIONS.find((f) => f === text);
    if (!name) throw new FormulaError({ kind: 'unknown', name: text });
    index++;
    const args = [sum()];
    while (args.length < (ARITY[name] ?? 1)) {
      if (peek() !== ';' && peek() !== ',') fail();
      index++;
      args.push(sum());
    }
    take(')');
    return { type: 'call', name, args };
  };

  const result = sum();
  return index < tokens.length ? fail() : result;
}

export function namesIn(expression: Expression): string[] {
  switch (expression.type) {
    case 'number':
      return [];
    case 'name':
      return [expression.name];
    case 'binary':
      return [...new Set([...namesIn(expression.left), ...namesIn(expression.right)])];
    case 'call':
      return [...new Set(expression.args.flatMap(namesIn))];
    default:
      return namesIn(expression.value);
  }
}

const plain = (value: number): Quantity => ({ value, dimension: NO_DIMENSION });
const scale = (dimension: Dimension, times: number) => addPowers(NO_DIMENSION, dimension, times);
const wrongUnits = (): never => {
  throw new FormulaError({ kind: 'units' });
};

const MATH: Record<
  Exclude<FunctionName, 'sqrt' | 'abs' | 'min' | 'max' | 'step'>,
  (x: number) => number
> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
};

/** Value and dimension in SI units. Division by zero and the like give a value that is not finite. */
export function evaluate(
  expression: Expression,
  quantities: Readonly<Record<string, Quantity>>,
): Quantity {
  switch (expression.type) {
    case 'number':
      return plain(expression.value);
    case 'name': {
      const { name } = expression;
      if (Object.hasOwn(quantities, name)) return quantities[name] as Quantity;
      if (Object.hasOwn(CONSTANTS, name)) return plain(CONSTANTS[name] as number);
      throw new FormulaError({ kind: 'unknown', name });
    }
    case 'negate': {
      const { value, dimension } = evaluate(expression.value, quantities);
      return { value: -value, dimension };
    }
    case 'call': {
      const [first, second] = expression.args.map((arg) => evaluate(arg, quantities)) as [
        Quantity,
        Quantity | undefined,
      ];
      const { value, dimension } = first;
      if (expression.name === 'min' || expression.name === 'max') {
        const other = second as Quantity;
        if (!sameDimension(dimension, other.dimension)) return wrongUnits();
        return { value: Math[expression.name](value, other.value), dimension };
      }
      // 0 before the argument reaches zero and 1 from then on, as a switch that turns on.
      if (expression.name === 'step') return plain(value >= 0 ? 1 : 0);
      if (expression.name === 'sqrt') {
        return { value: Math.sqrt(value), dimension: scale(dimension, 0.5) };
      }
      if (expression.name === 'abs') return { value: Math.abs(value), dimension };
      return isPlain(dimension) ? plain(MATH[expression.name](value)) : wrongUnits();
    }
    case 'binary': {
      const a = evaluate(expression.left, quantities);
      const b = evaluate(expression.right, quantities);
      switch (expression.operator) {
        case '+':
        case '-':
          if (!sameDimension(a.dimension, b.dimension)) return wrongUnits();
          return {
            value: expression.operator === '+' ? a.value + b.value : a.value - b.value,
            dimension: a.dimension,
          };
        case '*':
          return { value: a.value * b.value, dimension: addPowers(a.dimension, b.dimension) };
        case '/':
          return { value: a.value / b.value, dimension: addPowers(a.dimension, b.dimension, -1) };
        case '^':
          if (!isPlain(b.dimension)) return wrongUnits();
          // The unit of the result must not change with a slider.
          if (!isPlain(a.dimension) && namesIn(expression.right).length > 0) return wrongUnits();
          return { value: a.value ** b.value, dimension: scale(a.dimension, b.value) };
      }
    }
  }
}
