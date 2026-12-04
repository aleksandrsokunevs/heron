// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lesson } from '../test-lesson.ts';
import { HeronTraining } from './player.ts';
import { emptyProgress, loadProgress, parseProgress, saveProgress, summarize } from './progress.ts';

describe('progress', () => {
  it('drops unknown pages, questions and options', () => {
    const text = JSON.stringify({
      version: 1,
      lessonId: 'tests',
      visited: ['ievads', 'nav'],
      answers: { q: 7, x: 0 },
    });
    expect(parseProgress(text, lesson)).toEqual({ ...emptyProgress('tests'), visited: ['ievads'] });
  });

  it.each(['', 'null', '{}', '{"version":1,"lessonId":"cits","visited":[],"answers":{}}'])(
    'rejects %j',
    (text) => expect(parseProgress(text, lesson)).toBeNull(),
  );

  it('survives blocked storage', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    expect(loadProgress(lesson, blocked)).toEqual(emptyProgress('tests'));
    expect(saveProgress(emptyProgress('tests'), blocked)).toBe(false);
  });

  it('a page with an open question is not done', () => {
    const progress = { ...emptyProgress('tests'), visited: ['ievads', 'jautajums'] };
    expect(summarize(lesson, progress).done).toEqual([true, false]);
    expect(summarize(lesson, { ...progress, answers: { q: 1 } })).toEqual({
      done: [true, true],
      correct: 1,
      questions: 1,
    });
  });
});

describe('<heron-training>', () => {
  beforeEach(() => {
    localStorage.clear();
    location.hash = '';
  });
  afterEach(() => document.body.replaceChildren());

  async function mount(hash = '') {
    location.hash = hash;
    const player = new HeronTraining();
    player.lesson = lesson;
    document.body.append(player);
    await player.updateComplete;
    return player;
  }

  it('shows the metadata in the footer', async () => {
    const footer = (await mount()).querySelector('footer')?.textContent ?? '';
    for (const text of ['Autors Viens, Autors Divi', 'Skola', 'CC-BY-SA-4.0', 'Paraugs', 'Heron']) {
      expect(footer).toContain(text);
    }
  });

  it('opens the page in the address', async () => {
    const player = await mount('#jautajums');
    expect(player.querySelector('.page:not([hidden]) h2')?.textContent).toBe('Jautājums');
  });

  it('checks an answer, explains it and remembers it', async () => {
    const player = await mount('#jautajums');
    const quiz = player.querySelector('heron-quiz') as HTMLElementTagNameMap['heron-quiz'];
    (quiz.querySelectorAll('input')[1] as HTMLInputElement).dispatchEvent(new Event('change'));
    await quiz.updateComplete;
    expect(quiz.textContent).not.toContain('Tāpēc.');
    quiz.querySelector('form')?.dispatchEvent(new Event('submit'));
    await player.updateComplete;
    await quiz.updateComplete;
    expect(quiz.textContent).toContain('Pareizi!');
    expect(quiz.textContent).toContain('Tāpēc.');

    document.body.replaceChildren();
    expect((await mount()).textContent).toContain('Pareizas atbildes: 1 no 1');
  });
});
