import { createTranslator } from '@heron/models/i18n';

export const t = createTranslator({
  goal: 'Ko iemācīsies',
  'nav.title': 'Saturs',
  'nav.done': 'pabeigta',
  'nav.previous': 'Iepriekšējā',
  'nav.next': 'Nākamā',
  'nav.position': '{page}. lapa no {total}',
  'progress.pages': 'Pabeigtas lapas: {done} no {total}',
  'progress.answers': 'Pareizas atbildes: {correct} no {total}',
  'progress.export': 'Eksportēt manu progresu',
  'progress.import': 'Importēt',
  'progress.imported': 'Progress importēts.',
  'progress.importFailed': 'Šajā failā nav šīs nodarbības progresa.',
  'progress.notSaved': 'Pārlūks neļauj saglabāt progresu. Pirms aizvēršanas eksportē to failā.',
  'progress.fileName': '{lesson}-progress.json',
  'quiz.check': 'Pārbaudīt',
  'quiz.retry': 'Mēģināt vēlreiz',
  'quiz.correct': 'Pareizi!',
  'quiz.wrong': 'Nav pareizi.',
});
