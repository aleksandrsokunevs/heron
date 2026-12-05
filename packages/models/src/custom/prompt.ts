// Text for any AI chat: it writes a model file, and Heron checks the answer. No API, no keys.
import { FUNCTIONS } from '../calculator/expression.ts';
import { createTranslator } from '../i18n.ts';
import { checkModelFile } from './engine.ts';
import {
  FORMAT,
  FORMAT_VERSION,
  LIMITS,
  MODEL_AREAS,
  type ModelFile,
  type ModelFileInput,
} from './format.ts';

const t = createTranslator({
  areas:
    'control (vadība), pneumatics (pneimatika), electronics (elektronika), mechanics (mehānika), common (cits)',
});

/** A complete model that passes its own tests; the prompt shows it as the pattern. */
export const EXAMPLE_MODEL: ModelFileInput = {
  format: FORMAT,
  version: FORMAT_VERSION,
  id: 'rc-uzlade',
  title: 'Kondensatora uzlāde',
  area: 'electronics',
  summary:
    'Kondensators uzlādējas caur rezistoru. Skolēns redz, ka laika konstante τ = R·C nosaka, cik ātri spriegums tuvojas avota spriegumam.',
  meta: { authors: ['Heron'], license: 'CC-BY-SA-4.0', origin: 'Heron paraugs' },
  params: [
    { name: 'U', label: 'Avota spriegums', unit: 'V', value: 12, min: 1, max: 24, step: 0.5 },
    { name: 'R', label: 'Pretestība', unit: 'kΩ', value: 10, min: 1, max: 100, step: 1 },
    { name: 'C', label: 'Kapacitāte', unit: 'µF', value: 100, min: 10, max: 1000, step: 10 },
  ],
  values: [{ name: 'tau', label: 'Laika konstante', unit: 's', formula: 'R * C' }],
  simulation: {
    time: { unit: 's', end: '5 * tau', steps: 200 },
    states: [{ name: 'u', label: 'Spriegums', unit: 'V', initial: '0', rate: '(U - u) / (R * C)' }],
    curves: [{ name: 'i', label: 'Strāva', unit: 'mA', formula: '(U - u) / R' }],
  },
  view: [
    { type: 'chart', lines: ['u', 'U'] },
    { type: 'values', show: ['tau'] },
  ],
  tests: [
    { name: 'τ = R·C', expect: { tau: 1 } },
    { name: 'Pēc τ spriegums ir 63,2 % no U', at: 1, expect: { u: 7.5854 }, tolerance: 0.001 },
    { name: 'Sākumā strāva ir U/R', params: { R: 20 }, at: 0, expect: { u: 0, i: 0.6 } },
  ],
};

const RULES = `Tu raksti modeļa failu interaktīvu mācību nodarbību rīkam Heron. Fails ir JSON, nevis kods: Heron pats aprēķina formulas un simulāciju, pārbauda vienības un palaiž testus.

Formāts "${FORMAT}", versija ${FORMAT_VERSION}:
- id: mazie latīņu burti, cipari un "-". title: nosaukums latviski. area: viens no ${MODEL_AREAS.join(', ')} (${'{areas}'}).
- summary: 1–3 teikumi skolotājam: ko modelis rāda un ko skolēns no tā saprot.
- meta: authors (saraksts), license (piem., "CC-BY-SA-4.0"), origin (no kurienes formulas, ja zināms).
- params (1–${LIMITS.params}): slīdņi. name (kā formulā), label, unit, value (sākuma vērtība), min, max, step (nav obligāts).
- values (0–${LIMITS.values}): lielumi, ko aprēķina no parametriem un iepriekšējām vērtībām. name, label, unit, formula.
- simulation (nav obligāta, tikai ja kaut kas mainās laikā):
  - time: unit (piem., "s", "ms", "min"), end (formula vai skaitlis laika vienībā), steps (${LIMITS.steps[0]}–${LIMITS.steps[1]}, parasti 200).
  - states (1–${LIMITS.states}): lielumi, kas mainās laikā. name, label, unit, initial (formula), rate (izmaiņas ātrums, formula; vienība ir stāvokļa vienība sekundē).
  - curves (0–${LIMITS.curves}): lielumi katrā laika brīdī no t, stāvokļiem un iepriekšējām līknēm. name, label, unit, formula.
- view (1–${LIMITS.view}): {"type": "chart", "lines": [...]} rāda stāvokļus un līknes laikā (ne vairāk par 2, ne vairāk par 2 vienībām; parametri un vērtības ir horizontālas līnijas); {"type": "values", "show": [...]} rāda parametrus un vērtības.
- tests (1–${LIMITS.tests}): zināmas vērtības no mācību grāmatas vai aprēķina ar roku. params (parametri, kas atšķiras no sākuma vērtībām), at (laika brīdis, vajadzīgs stāvokļiem un līknēm), expect (gaidītās vērtības to vienībās), tolerance (relatīva, parasti 0.001; pārslēgšanai simulācijā 0.01). Testi ir obligāti, un modelis netiks pieņemts, ja kāds neiziet.

Formulas:
- + - * / ^, iekavas, pi un funkcijas ${FUNCTIONS.join(', ')}. min(a; b) un max(a; b) ierobežo; step(x) ir 0, kamēr x < 0, un 1 pēc tam (ieslēgšana laikā: step(t - t_1)).
- Decimāldaļas ar punktu. Funkciju argumentus atdala ar ";".
- Nosaukumi: burti un cipari, apakšraksts aiz "_" (U_1, t_on). Rezervēti: t (laiks), pi, model un funkciju nosaukumi.
- Pie skaitļiem nedrīkst rakstīt vienības ("1 bar" nav atļauts). Konstantes, piemēram, atmosfēras spiedienu, ieliec kā parametru vai vērtību ar savu vienību. Skaitlis bez nosaukumiem nozīmē vērtību lieluma paša vienībā ("0" voltos, ja vienība ir V).
- Heron pats pārrēķina vienības (mm, kΩ, µF, bar, l/min), tāpēc formulās nav pārrēķina koeficientu. Formulas vienībai jāsakrīt ar norādīto.
- Vienības: m, g, t, s, min, h, A, K, °C, l, N, Pa, bar, J, W, V, Ω, S, F, H, C, T, Wb, Hz, rad, °, %, apgr ar priedēkļiem n µ m c d k M G un pakāpēm (mm², m/s, N·m, l/min, 1/min). Bezizmēra lielumam unit ir "".
- Vienā formulā var lietot tikai to, kas ir definēts agrāk: vērtībās parametrus un iepriekšējās vērtības; sākuma vērtībās un "end" arī vērtības; līknēs un izmaiņas ātrumā arī t, stāvokļus un līknes.

Ja uzdevumu nevar aprakstīt ar šīm iespējām (piemēram, vajag loģiku, tabulas, animētu shēmu vai nepārtrauktu notikumu secību), neizdomā apiešanas ceļus: atbildi vienā teikumā, ko tieši nevar, lai skolotājs var pieprasīt jaunu iebūvētu modeli.

Paraugs:
{example}

Atbildi tikai ar vienu JSON objektu bez paskaidrojumiem un bez \`\`\`.`;

/** The whole prompt; the teacher pastes the answer back into Heron. */
export function modelPrompt(request: string, current?: ModelFile | null): string {
  const example = JSON.stringify(EXAMPLE_MODEL, null, 2);
  const rules = RULES.replace('{areas}', t('areas')).replace('{example}', example);
  const task = current
    ? `Uzdevums: izmaini šo modeli.\n${request.trim()}\n\nPašreizējais fails:\n${JSON.stringify(current, null, 2)}`
    : `Uzdevums: izveido modeli.\n${request.trim()}`;
  return `${rules}\n\n${task}`;
}

/** Text from the answer of an AI chat, which often wraps the JSON in a code block or a sentence. */
export function jsonFromAnswer(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end < start) throw new SyntaxError('no object');
  return JSON.parse(answer.slice(start, end + 1)) as unknown;
}

/** For the AI that writes a lesson: what this model of the lesson shows and what can be set. */
export function describeModelFile(file: ModelFile): string {
  const check = checkModelFile(file);
  const lines = [
    `Modelis "custom" ("${file.title}", fails "${file.id}"): ${file.summary}`,
    'Parametri (sākuma vērtība; robežas):',
    ...file.params.map(
      (p) => `- ${p.name}: ${p.label}${p.unit && `, ${p.unit}`} (${p.value}; ${p.min}–${p.max})`,
    ),
    'Laukā "config" ir "model" (šis fails, nemaini to) un parametru sākuma vērtības, piemēram, {"' +
      `${file.params[0]?.name ?? 'x'}": ${file.params[0]?.value ?? 0}}. Laukā "locked" uzskaita parametrus, kurus skolēns nedrīkst mainīt.`,
  ];
  if (!check.ok) lines.push('Šis fails pašlaik nav derīgs.');
  return lines.join('\n');
}
