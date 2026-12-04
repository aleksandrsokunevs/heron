// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Deck, type OpenLink } from './deck.ts';
import { commandFor } from './keys.ts';
import { formatTime } from './presenter.ts';

/** Connects decks directly, like windows on one channel. */
function network() {
  const receivers = new Set<Parameters<OpenLink>[1]>();
  const open: OpenLink = (_name, receive) => {
    receivers.add(receive);
    return {
      send: (message) =>
        [...receivers].forEach((r) => r !== receive && r(structuredClone(message))),
      close: () => receivers.delete(receive),
    };
  };
  return (follower: boolean, slide = 0) =>
    new Deck({ lessonId: 'l', slideCount: 5, slide, follower, onChange: () => undefined, open });
}

describe('Deck', () => {
  it('a presenter window takes over the state and both follow each other', () => {
    const join = network();
    const show = join(false, 2);
    const presenter = join(true);
    expect(presenter.state.slide).toBe(2);
    presenter.go(3);
    expect(show.state.slide).toBe(3);
    show.update({ revealed: ['q'], unlocked: true });
    expect(presenter.state).toEqual(show.state);
  });

  it('is not connected without the slides', () => {
    expect(network()(true).connected).toBe(false);
  });

  it('reloading the slides continues from the presenter window', () => {
    const join = network();
    const first = join(false);
    const presenter = join(true);
    presenter.go(4);
    first.close();
    expect(join(false).state.slide).toBe(4);
  });

  it('stays within the slides and ends the black screen when turning', () => {
    const deck = network()(false);
    deck.go(-1);
    expect(deck.state.slide).toBe(0);
    deck.update({ black: true });
    deck.go(99);
    expect(deck.state).toMatchObject({ slide: 4, black: false });
  });
});

describe('keys', () => {
  const press = (key: string, selector?: string) => {
    document.body.innerHTML =
      '<input type="range"><input type="number"><button></button><div></div>';
    let result: ReturnType<typeof commandFor> = null;
    const listener = (event: Event) => (result = commandFor(event as KeyboardEvent));
    document.body.addEventListener('keydown', listener);
    const target = document.querySelector(selector ?? 'div') as Element;
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    document.body.removeEventListener('keydown', listener);
    return result;
  };

  it.each([
    ['ArrowRight', undefined, 'next'],
    [' ', undefined, 'next'],
    ['PageUp', undefined, 'previous'],
    ['B', undefined, 'black'],
    ['Escape', undefined, 'overview'],
    ['ArrowRight', '[type=range]', null],
    ['PageDown', '[type=range]', 'next'],
    ['s', '[type=range]', 'presenter'],
    ['s', '[type=number]', null],
    [' ', 'button', null],
    ['x', undefined, null],
  ])('%j on %s means %s', (key, target, expected) => expect(press(key, target)).toBe(expected));
});

it('formats the time', () => {
  expect(formatTime(65_000)).toBe('01:05');
  expect(formatTime(3_725_000)).toBe('1:02:05');
});
