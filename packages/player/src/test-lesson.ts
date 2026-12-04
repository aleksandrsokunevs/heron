import type { Lesson } from '@heron/schema';

export const lesson: Lesson = {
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
        { id: 'f', type: 'formula', latex: '\\frac{1}{2}' },
      ],
    },
  ],
};
