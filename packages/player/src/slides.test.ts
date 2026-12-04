import { expect, it } from 'vitest';
import { packSlides, type Unit } from './slides.ts';

/** Stacks units of the given heights; "s" marks a solo unit and "k" one kept with the next. */
function stack(...items: [height: number, kind?: 's' | 'k'][]): Unit[] {
  let top = 0;
  return items.map(([height, kind]) => {
    const unit = { top, bottom: top + height, solo: kind === 's', keepWithNext: kind === 'k' };
    top += height;
    return unit;
  });
}

it.each<[string, Unit[], number[]]>([
  ['keeps a short page on one slide', stack([40], [40]), [0]],
  ['starts a new slide when the page is full', stack([60], [40], [30]), [0, 2]],
  [
    'gives models and questions their own slides',
    stack([10], [10, 's'], [10, 's'], [10]),
    [0, 1, 2, 3],
  ],
  ['moves a heading to the slide of its text', stack([60], [20, 'k'], [50]), [0, 1]],
  ['leaves an introduction before a model where it is', stack([20], [20, 'k'], [50, 's']), [0, 2]],
  ['does not lose a unit taller than a slide', stack([20, 'k'], [300], [20]), [0, 1, 2]],
  ['handles an empty page', [], []],
])('%s', (_name, units, expected) => expect(packSlides(units, 100)).toEqual(expected));
