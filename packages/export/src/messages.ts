import { createTranslator } from '@heron/models/i18n';

export const t = createTranslator({
  usage: [
    'Lietošana: pnpm heron export <nodarbība.json> [--target all|training|presentation] [-o <kur>] [--brand <zīmols.json>]',
    '  all           abi faili; -o ir mape (noklusējums)',
    '  training      mācību fails skolēnam; -o ir fails',
    '  presentation  prezentācija klasei; -o ir fails',
    '  --brand       skolas logo, krāsas un fonti; failu lejupielādē Heron lapā "Skolas zīmols"',
  ].join('\n'),
  folderNeeded:
    'Ar --target all rodas divi faili, tāpēc -o jābūt mapei, nevis "{output}". Vienam failam pievieno --target training vai --target presentation.',
  readFailed: 'Nevar nolasīt failu: {file}',
  writeFailed: 'Nevar ierakstīt failu: {file} ({reason})',
  badJson: 'Fails nav derīgs JSON: {file} ({reason})',
  badJsonAt: 'Fails nav derīgs JSON: {file}, kļūda {line}. rindā, {column}. zīmē',
  invalid: 'Nodarbībā ir kļūdas ({count}):',
  invalidBrand: 'Zīmola failā ir kļūdas: {file}',
  noPlayer: 'Atskaņotājs vēl nav uzbūvēts. Vispirms palaid: pnpm build',
  formula: 'formulu nevar attēlot: {reason}',
  imageRemote:
    'attēls "{src}" ir internetā; lejupielādē to nodarbības mapē, lai fails strādā bezsaistē',
  imageOutside: 'attēlam "{src}" jāatrodas nodarbības faila mapē',
  imageType: 'attēla "{src}" formāts nav atbalstīts; der {types}',
  imageMissing: 'attēls "{src}" nav atrasts',
  done: 'Izveidots {file} ({size} KB)',
  large: 'Uzmanību: {file} ir lielāks par 1 MB.',
  slideTooFull:
    'Uzmanību: {slide}. slaids "{title}" ir par pilnu 1280×720 ekrānam (aptuveni par {excess} px). Prezentācijā tas tiks samazināts; labāk sadali to divās lapās.',
  'empty.training': 'mācību failam nepaliek neviena lapa; pārbaudi visibleIn',
  'empty.presentation': 'prezentācijai nepaliek neviena lapa; pārbaudi visibleIn',
});
