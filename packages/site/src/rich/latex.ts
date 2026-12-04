/** MathLive has a few commands of its own; the player shows formulas with KaTeX. */
const REPLACEMENTS: [RegExp, string][] = [
  [/\\differentialD(?![a-zA-Z])\s*/g, 'd '],
  [/\\exponentialE(?![a-zA-Z])\s*/g, 'e '],
  [/\\imaginaryI(?![a-zA-Z])\s*/g, 'i '],
  [/\\mleft(?![a-zA-Z])/g, '\\left'],
  [/\\mright(?![a-zA-Z])/g, '\\right'],
  [/\\placeholder(\[[^\]]*\])?\{[^{}]*\}/g, '{}'],
];

export const toKatex = (latex: string): string =>
  REPLACEMENTS.reduce((text, [pattern, value]) => text.replace(pattern, value), latex).trim();
