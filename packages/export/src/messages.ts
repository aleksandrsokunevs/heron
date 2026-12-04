import { createTranslator } from '@heron/models/i18n';

export const t = createTranslator({
  usage: 'Lietošana: pnpm heron export <nodarbība.json> [-o <fails.html>]',
  readFailed: 'Nevar nolasīt failu: {file}',
  writeFailed: 'Nevar ierakstīt failu: {file} ({reason})',
  badJson: 'Fails nav derīgs JSON: {file} ({reason})',
  badJsonAt: 'Fails nav derīgs JSON: {file}, kļūda {line}. rindā, {column}. zīmē',
  invalid: 'Nodarbībā ir kļūdas ({count}):',
  noPlayer: 'Atskaņotājs vēl nav uzbūvēts. Vispirms palaid: pnpm build',
  formula: 'formulu nevar attēlot: {reason}',
  imageRemote:
    'attēls "{src}" ir internetā; lejupielādē to nodarbības mapē, lai fails strādā bezsaistē',
  imageOutside: 'attēlam "{src}" jāatrodas nodarbības faila mapē',
  imageType: 'attēla "{src}" formāts nav atbalstīts; der {types}',
  imageMissing: 'attēls "{src}" nav atrasts',
  done: 'Izveidots {file} ({size} KB)',
  large: 'Uzmanību: fails ir lielāks par 1 MB.',
});
