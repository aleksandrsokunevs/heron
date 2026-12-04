// @vitest-environment happy-dom
import type { Lesson } from '@heron/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { embedLesson } from './embed.ts';
import { imageSources, renderMarkdown } from './markdown.ts';
import { HeronPlayer } from './player.ts';
import { emptyProgress, loadProgress, parseProgress, saveProgress, summarize } from './progress.ts';
import { formatHash, parseHash } from './routing.ts';

const lesson: Lesson = {
  schemaVersion: 0,
  id: 'tests',
  title: 'Tests',
  language: 'lv',
  meta: {
    authors: ['Autors Viens', 'Autors Divi'],
    rightsHolder: 'Skola',
    license: 'CC-BY-SA-4.0',
    origin: 'Paraugs',
    createdAt: '2026-12-04',
  },
  pages: [
    {
      id: 'ievads',
      title: 'Ievads',
      blocks: [{ id: 't', type: 'text', markdown: '# Virsraksts' }],
    },
    {
      id: 'jautajums',
      title: 'Jautājums',
      blocks: [
        {
          id: 'q',
          type: 'quiz',
          question: 'Kas?',
          options: ['A', 'B'],
          correct: 1,
          explanation: 'Tāpēc.',
        },
        { id: 'n', type: 'teacherNote', markdown: 'Slepena piezīme' },
        { id: 'f', type: 'formula', latex: '\\frac{1}{2}' },
      ],
    },
  ],
};

describe('routing', () => {
  const ids = ['a', 'b'];
  it.each([
    ['', { page: 0, presenter: false }],
    ['#b', { page: 1, presenter: false }],
    ['#presenter', { page: 0, presenter: true }],
    ['#presenter/b', { page: 1, presenter: true }],
    ['#nav', null],
  ])('parses %j', (hash, expected) => expect(parseHash(hash, ids)).toEqual(expected));

  it('formats what it parses', () => {
    expect(formatHash({ page: 1, presenter: true }, ids)).toBe('#presenter/b');
    expect(formatHash({ page: 0, presenter: false }, ids)).toBe('#a');
  });
});

describe('markdown', () => {
  it('never passes raw HTML or script links through', () => {
    expect(renderMarkdown('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('<a');
  });

  it('starts headings at h3', () => expect(renderMarkdown('# A')).toBe('<h3>A</h3>\n'));

  it('replaces image sources with embedded data', () => {
    const source = 'Teksts ![Shēma](att/a%20b.png)';
    const [src] = imageSources(source) as [string];
    expect(renderMarkdown(source, { [src]: 'data:image/png;base64,AA==' })).toContain(
      'src="data:image/png;base64,AA=="',
    );
  });
});

describe('embedLesson', () => {
  it('keeps special characters from breaking the page', () => {
    const title = '</script><b>$& "x"';
    const html = embedLesson('<!--heron:head-->|<!--heron:lesson-->', {
      lesson: { ...lesson, title },
      assets: {},
    });
    expect(html).not.toContain('</script><b>');
    const json = /id="heron-data">(.*?)<\/script>/s.exec(html)?.[1] as string;
    expect(JSON.parse(json).lesson.title).toBe(title);
  });
});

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

describe('<heron-player>', () => {
  beforeEach(() => {
    localStorage.clear();
    location.hash = '';
  });
  afterEach(() => document.body.replaceChildren());

  async function mount(hash = '') {
    location.hash = hash;
    const player = new HeronPlayer();
    player.lesson = lesson;
    document.body.append(player);
    await player.updateComplete;
    return player;
  }
  const visible = (p: HeronPlayer) => p.querySelector('.page:not([hidden]) h2')?.textContent;
  const key = async (p: HeronPlayer, name: string, target: EventTarget = window) => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    await p.updateComplete;
  };

  it('shows the metadata in the footer', async () => {
    const footer = (await mount()).querySelector('footer')?.textContent ?? '';
    for (const text of ['Autors Viens, Autors Divi', 'Skola', 'CC-BY-SA-4.0', 'Paraugs', 'Heron']) {
      expect(footer).toContain(text);
    }
  });

  it('arrows turn pages only while presenting', async () => {
    const player = await mount();
    await key(player, 'ArrowRight');
    expect(visible(player)).toBe('Ievads');
    await key(player, 'p');
    await key(player, 'ArrowRight');
    expect(visible(player)).toBe('Jautājums');
    expect(location.hash).toBe('#jautajums');
    await key(player, 'ArrowLeft', player.querySelector('input') as HTMLInputElement);
    expect(visible(player)).toBe('Jautājums');
  });

  it('shows teacher notes only with #presenter', async () => {
    expect((await mount('#jautajums')).textContent).not.toContain('Slepena piezīme');
    document.body.replaceChildren();
    const player = await mount('#presenter/jautajums');
    expect(player.textContent).toContain('Slepena piezīme');
    expect(player.querySelector('.presenting')).not.toBeNull();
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
