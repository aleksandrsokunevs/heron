import { createTranslator } from '@heron/models/i18n';

/** Text used by every player. The rest is split, so that each file carries only its own. */
export const t = createTranslator({
  'meta.authors': 'Autori: {value}',
  'meta.rightsHolder': 'Tiesību īpašnieks: {value}',
  'meta.license': 'Licence: {value}',
  'meta.origin': 'Izcelsme: {value}',
  'meta.madeWith': 'Izveidots ar Heron',
  'quiz.label': 'Jautājums',
  'error.noLesson': 'Šajā failā nav nodarbības datu.',
});
