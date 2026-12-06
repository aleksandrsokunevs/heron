import { describe, expect, it } from 'vitest';
import { DRAFT_MODELS, draftFromAnswer, lessonPrompt, repairPrompt } from './lesson-draft.ts';

const author = { author: 'Anna Ozola', today: '2026-12-06' };

const answer = {
  title: 'Ievads PID regulēšanā',
  goal: 'Skolēns paskaidro Kp ietekmi.',
  pages: [
    { title: 'Kāpēc regulēt', blocks: [{ type: 'text', markdown: 'Teksts.' }] },
    {
      title: 'Proporcionālā daļa',
      blocks: [
        { type: 'model', model: 'pid-step', config: { kp: 2 }, locked: ['tau'] },
        { type: 'text', markdown: 'Maini Kp.' },
      ],
    },
    {
      title: 'Pārbaudi sevi',
      blocks: [
        {
          type: 'quiz',
          question: 'Kas notiek, ja Kp palielina?',
          options: ['Ātrāka reakcija', 'Nekas'],
          correct: 0,
          explanation: 'Lielāks pastiprinājums.',
        },
      ],
    },
  ],
};

describe('lessonPrompt', () => {
  it('describes only the models that are offered and can be drafted', () => {
    const prompt = lessonPrompt({
      topic: 'PID',
      minutes: 45,
      models: ['pid-step', 'find-error', 'custom'],
    });
    expect(prompt).toContain('### pid-step');
    expect(prompt).not.toContain('### find-error');
    expect(prompt).not.toContain('### custom');
    expect(prompt).not.toContain('### cylinder');
    expect(prompt).toContain('apmēram 9 lapas');
    expect(prompt.trimEnd().endsWith('Tēma: PID')).toBe(true);
  });

  it('adds the notes of the teacher and says when there are no models', () => {
    const prompt = lessonPrompt({ topic: 'SQL', details: '  2. kurss  ', minutes: 10, models: [] });
    expect(prompt).toContain('Modeļus šajā nodarbībā neizmanto.');
    expect(prompt).toContain('Skolotāja piezīmes:\n2. kurss');
    expect(prompt).toContain('apmēram 3 lapas');
  });

  it('offers every model except those that need a drawing or a file', () => {
    expect(DRAFT_MODELS).toContain('osi');
    expect(DRAFT_MODELS).not.toContain('find-error');
    expect(DRAFT_MODELS).not.toContain('custom');
  });
});

describe('draftFromAnswer', () => {
  it('adds ids, versions, the date and the rights of the author', () => {
    const result = draftFromAnswer(JSON.stringify(answer), author);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { lesson } = result;
    expect(lesson.id).toBe('ievads-pid-regulesana');
    expect(lesson.date).toBe('2026-12-06');
    expect(lesson.meta).toEqual({
      authors: ['Anna Ozola'],
      rightsHolder: 'Anna Ozola',
      license: 'CC-BY-SA-4.0',
      createdAt: '2026-12-06',
    });
    expect(lesson.pages.map((p) => p.id)).toEqual(['lapa-1', 'lapa-2', 'lapa-3']);
    expect(lesson.pages.flatMap((p) => p.blocks.map((b) => b.id))).toEqual([
      'bloks-1',
      'bloks-2',
      'bloks-3',
      'bloks-4',
    ]);
    expect(lesson.pages[1]?.blocks[0]).toMatchObject({ model: 'pid-step', version: 1 });
  });

  it('replaces ids and fields that the AI should not have written', () => {
    const extra = {
      ...answer,
      id: 'Nepareizs id',
      meta: { authors: ['AI'] },
      pages: answer.pages.map((page) => ({ ...page, id: 'x' })),
    };
    const result = draftFromAnswer(`Lūdzu!\n\`\`\`json\n${JSON.stringify(extra)}\n\`\`\``, author);
    expect(result.ok && result.lesson.meta.authors).toEqual(['Anna Ozola']);
    expect(result.ok && result.lesson.pages[2]?.id).toBe('lapa-3');
  });

  it('reports what is wrong, with paths that the AI can find in its answer', () => {
    const text = JSON.stringify(answer)
      .replace('"correct":0', '"correct":5')
      .replace('"kp":2', '"kp":500');
    const result = draftFromAnswer(text, author);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((i) => i.path)).toEqual([
      'pages[1].blocks[0].config.kp',
      'pages[2].blocks[0].correct',
    ]);
  });

  it('accepts the draft without the name of the author', () => {
    const result = draftFromAnswer(JSON.stringify(answer), { ...author, author: '' });
    expect(result.ok).toBe(true);
  });

  it('explains an answer without JSON', () => {
    const result = draftFromAnswer('Atvainojiet, nevaru.', author);
    expect(result).toEqual({
      ok: false,
      issues: [{ path: '', message: 'atbildē nav JSON objekta' }],
    });
    expect(draftFromAnswer('[1, 2]', author).ok).toBe(false);
  });
});

describe('repairPrompt', () => {
  it('lists the issues after the first answer', () => {
    const text = repairPrompt('UZDEVUMS', '{"a":1}', [{ path: 'pages', message: 'trūkst' }]);
    expect(text).toMatch(/^UZDEVUMS\n\n.*\{"a":1\}.*- pages: trūkst/s);
  });
});
