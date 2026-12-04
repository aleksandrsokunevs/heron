import { expect, it } from 'vitest';
import { spotAt } from './check.ts';

const spots = [
  { x: 20, y: 50, radius: 5, explanation: '' },
  { x: 80, y: 50, radius: 10, explanation: '' },
];

it('accepts a click inside the circle around a mistake', () => {
  expect(spotAt(spots, { x: 23, y: 50 }, 0.5)).toBe(0);
  expect(spotAt(spots, { x: 26, y: 50 }, 0.5)).toBe(-1);
  expect(spotAt(spots, { x: 89, y: 50 }, 0.5)).toBe(1);
  expect(spotAt([], { x: 1, y: 1 }, 1)).toBe(-1);
});

it('is a circle on the screen, whatever the shape of the image', () => {
  // On an image twice as wide as high, 9 % of the height is 4.5 % of the width.
  expect(spotAt(spots, { x: 20, y: 59 }, 0.5)).toBe(0);
  expect(spotAt(spots, { x: 20, y: 59 }, 1)).toBe(-1);
});
