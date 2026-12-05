import { MODEL_IDS } from '@heron/models';
import { EXAMPLE_MODEL } from '@heron/models/custom/prompt';
import { validateLesson, type Lesson, type Page } from '@heron/schema';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addPage,
  BLOCK_TYPES,
  duplicatePage,
  isEditable,
  move,
  newLesson,
  rename,
  setVisibility,
  slugify,
  visibilityOf,
} from './edit.ts';
import { findProblems, targetProblem } from './issues.ts';
import { previewLesson } from './preview/lesson.ts';

const sample = () =>
  JSON.parse(
    readFileSync(new URL('../../../examples/pid-ievads.json', import.meta.url), 'utf8'),
  ) as Lesson;

const texts = (lesson: Lesson) => findProblems(lesson).map((problem) => problem.text);

describe('editing a lesson', () => {
  it('makes file names from Latvian titles', () => {
    expect(slugify('Ievads PID regulēšanā')).toBe('ievads-pid-regulesana');
    expect(slugify('  Žāvētājs: ķēde Nr. 2!  ')).toBe('zavetajs-kede-nr-2');
  });

  it('lets the file name follow the title until the author changes it', () => {
    const lesson = newLesson('A', '2026-12-04');
    expect(rename(lesson, 'Pneimatika').id).toBe('pneimatika');
    expect(rename(rename(lesson, ''), 'Pneimatika').id).toBe('pneimatika');
    expect(rename({ ...lesson, id: 'mans-fails' }, 'Pneimatika').id).toBe('mans-fails');
  });

  it('moves items and ignores moves out of the list', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 2, 3)).toEqual(['a', 'b', 'c']);
  });

  it('adds a block where it is asked for, or at the end', () => {
    const page = (lesson: ReturnType<typeof sample>) =>
      lesson.pages[0]?.blocks.map((block) => block.type);
    const before = page(sample()) ?? [];
    expect(page(addBlock(sample(), 0, 'quiz'))).toEqual([...before, 'quiz']);
    expect(page(addBlock(sample(), 0, 'quiz', undefined, undefined, 0))).toEqual([
      'quiz',
      ...before,
    ]);
    expect(page(addBlock(sample(), 0, 'quiz', undefined, undefined, 1))?.[1]).toBe('quiz');
  });

  it('keeps every id unique when pages and blocks are added or copied', () => {
    let lesson = sample();
    for (let i = 0; i < 3; i++) lesson = duplicatePage(addPage(lesson, i), 4);
    for (const type of BLOCK_TYPES) lesson = addBlock(lesson, 0, type);
    expect(texts(lesson).filter((text) => text.includes('unikāl'))).toEqual([]);
    expect(isEditable(lesson)).toBe(true);
  });

  it.each(MODEL_IDS)(
    'adds the model %s that is valid at once, or explains what is missing',
    (id) => {
      const lesson = addBlock(sample(), 0, 'model', id);
      expect(isEditable(lesson)).toBe(true);
      const problems = texts(lesson);
      if (id === 'find-error') {
        expect(problems).toContain(
          '1. lapa, Atrodi kļūdu shēmā, Kļūdu vietas: attēlā vēl nav atzīmēta kļūda',
        );
      } else expect(problems).toEqual([]);
    },
  );

  it('adds a model of the library with its own copy of the file and names it by its title', () => {
    const file = { ...structuredClone(EXAMPLE_MODEL), title: 'Mana RC' };
    const lesson = addBlock(sample(), 0, 'model', 'custom', file);
    const block = lesson.pages[0]?.blocks.at(-1);
    expect(block).toMatchObject({ model: 'custom', config: { model: { title: 'Mana RC' } } });
    file.title = 'Mainīts pēc tam';
    expect(block).toMatchObject({ config: { model: { title: 'Mana RC' } } });
    expect(texts(lesson)).toEqual([]);
    (file.tests[0] as { expect: object }).expect = { tau: 2 };
    expect(texts(addBlock(sample(), 0, 'model', 'custom', file))).toEqual([
      '1. lapa, Mainīts pēc tam, modeļa fails: gaidīja tau = 2 s, bet iznāca 1 s',
    ]);
  });

  it('names the variable or parameter that has a problem', () => {
    const lesson = addBlock(sample(), 0, 'model', 'calculator');
    const block = lesson.pages[0]?.blocks.at(-1);
    if (block?.type !== 'model' || block.model !== 'calculator') throw new Error('No calculator');
    block.config.formula = 'p + D';
    expect(texts(lesson)).toEqual([
      '1. lapa, Formulu kalkulators, Formula: formulā ir saskaitītas vai salīdzinātas dažādas vienības',
    ]);
    block.config.variables[1] = { ...block.config.variables[1], unit: 'xyz' } as never;
    expect(texts(lesson)).toEqual([
      '1. lapa, Formulu kalkulators, 2. mainīgais: nav zināma vienība "xyz"',
    ]);
  });

  it('leaves visibleIn out when the item is visible everywhere', () => {
    const page = setVisibility<Page>({ id: 'a', title: 'A', blocks: [] }, 'training');
    expect(visibilityOf(page)).toBe('training');
    expect('visibleIn' in setVisibility(page, 'both')).toBe(false);
  });

  it('opens unfinished lessons but not other files', () => {
    expect(isEditable(newLesson('', '2026-12-04'))).toBe(true);
    expect(isEditable({ name: 'x' })).toBe(false);
    expect(isEditable(null)).toBe(false);
    expect(isEditable({ ...sample(), schemaVersion: 7 })).toBe(false);
    const lesson = sample();
    const [first] = lesson.pages;
    expect(isEditable({ ...lesson, title: '', pages: [first, first] })).toBe(false);
  });
});

describe('problems', () => {
  it('finds none in the sample lesson', () => {
    expect(texts(sample())).toEqual([]);
  });

  it('names the place in words and the page to open', () => {
    const lesson = addBlock(newLesson('', '2026-12-04'), 0, 'quiz');
    expect(findProblems(lesson)).toContainEqual({
      page: null,
      text: 'Par nodarbību, Autori: nedrīkst būt tukšs',
    });
    expect(findProblems(lesson)).toContainEqual({
      page: 0,
      text: '1. lapa, Jautājums, Skaidrojums pēc atbildes: nedrīkst būt tukšs',
    });
  });

  it('reports wrong formulas and images that would be missing in the file', () => {
    const lesson = sample();
    lesson.pages[0]?.blocks.push(
      { id: 'f', type: 'formula', latex: '\\frac{1' },
      { id: 'i', type: 'text', markdown: '![](shema.png)' },
    );
    expect(texts(lesson)).toHaveLength(2);
    expect(texts(lesson).join()).toContain('shema.png');
  });

  it('reports a target without pages only for that target', () => {
    const lesson = sample();
    const only = { ...lesson, pages: lesson.pages.map((page) => setVisibility(page, 'training')) };
    expect(findProblems(only)).toEqual([]);
    expect(targetProblem(only, 'training')).toBeUndefined();
    expect(targetProblem(only, 'presentation')).toBeDefined();
  });
});

describe('preview', () => {
  it('replaces unfinished blocks and keeps teacher notes out of training', () => {
    let lesson = addBlock(sample(), 1, 'quiz');
    lesson = addBlock(lesson, 1, 'teacherNote');
    const draft = { id: 'abc', updatedAt: '', lesson };
    const preview = previewLesson(draft, 'training', false);
    expect(preview.id).toBe('draft-abc');
    expect(validateLesson(preview).ok).toBe(true);
    expect(JSON.stringify(preview)).toContain('Šis bloks vēl nav pabeigts');
    expect(JSON.stringify(preview)).not.toContain('teacherNote');
  });
});
