// A lesson draft from any AI: the prompt, and the answer turned into a lesson that the schema
// accepts. The AI writes only the content; Heron adds ids, versions and the rights of the author.
import { MODEL_IDS, MODELS, type ModelId } from '@heron/models';
import { jsonFromAnswer } from '@heron/models/custom/prompt';
import { createTranslator } from '@heron/models/i18n';
import { validateLesson, type Lesson, type LessonIssue } from '@heron/schema';

export {
  AiError,
  DEFAULT_THINKING,
  THINKING_LEVELS,
  type AiOptions,
  type AiProblem,
  type AiProvider,
  type ThinkingLevel,
} from './provider.ts';

/** Models that an AI can set up from text alone: find-error needs a drawing, custom a model file. */
export const DRAFT_MODELS: readonly ModelId[] = MODEL_IDS.filter(
  (id) => id !== 'find-error' && id !== 'custom',
);

export const DRAFT_LIMITS = {
  topic: 300,
  details: 2000,
  minMinutes: 10,
  maxMinutes: 240,
  /** Characters of an answer; a long lesson is about a tenth of it. */
  answer: 400_000,
} as const;

export type DraftRequest = {
  /** What the lesson is about. */
  topic: string;
  /** Goals, learners, what they already know: anything the teacher wants to add. */
  details?: string | undefined;
  minutes: number;
  /** Models that the teacher offers in the editor; others are left out of the prompt. */
  models: readonly ModelId[];
};

const t = createTranslator({
  noJson: 'atbildē nav JSON objekta',
  notObject: 'jābūt JSON objektam ar laukiem title un pages',
  tooLong: 'atbilde ir pārāk gara',
  title: 'Nodarbība',
});

const EXAMPLE = {
  title: 'Spiediens un spēks',
  goal: 'Skolēns aprēķina cilindra spēku no spiediena un virzuļa laukuma.\nSkolēns paskaidro, kāpēc ievilkšanas spēks ir mazāks.',
  pages: [
    {
      title: 'Kas ir spiediens',
      blocks: [
        {
          type: 'text',
          markdown:
            'Spiediens ir spēks, kas iedarbojas uz laukuma vienību.\n\n- Mērvienība: paskāls (Pa), pneimatikā bieži bārs (1 bar = 100 000 Pa).\n- Manometrs rāda spiedienu virs atmosfēras spiediena.',
        },
        { type: 'formula', latex: 'p = \\frac{F}{A}' },
        {
          type: 'teacherNote',
          markdown: 'Pajautā, kur skolēni ikdienā ir redzējuši manometru.',
        },
      ],
    },
    {
      title: 'Pārbaudi sevi',
      blocks: [
        {
          type: 'quiz',
          question: 'Kā mainās spēks, ja spiedienu divkāršo un laukums paliek tas pats?',
          options: ['Divkāršojas', 'Paliek tas pats', 'Samazinās divas reizes'],
          correct: 0,
          explanation: 'F = p · A, tāpēc spēks ir proporcionāls spiedienam.',
        },
      ],
    },
  ],
};

const pagesFor = (minutes: number) => Math.min(20, Math.max(3, Math.round(minutes / 5)));

function modelSection(models: readonly ModelId[]): string {
  if (models.length === 0) return 'Modeļus šajā nodarbībā neizmanto.';
  const list = models.map((id) => {
    const { preset } = MODELS[id];
    const example = JSON.stringify({ type: 'model', model: id, ...preset });
    return `### ${id}\n${MODELS[id].describe()}\nPiemērs: ${example}`;
  });
  return `Pieejamie modeļi (izmanto tikai tos, un tikai tad, ja tie palīdz saprast tēmu; parametru vērtībām jābūt robežās):\n\n${list.join('\n\n')}`;
}

/** The whole prompt; the server sends it to Gemini, or the teacher copies it into any AI chat. */
export function lessonPrompt({ topic, details, minutes, models }: DraftRequest): string {
  const allowed = models.filter((id) => DRAFT_MODELS.includes(id));
  return `Tu veido mācību nodarbības melnrakstu rīkam Heron. Heron no tā izveido slaidus skolotājam klasē un failu skolēnam patstāvīgam darbam. Skolotājs melnrakstu pārbaudīs un labos redaktorā.

Atbildi ar vienu JSON objektu:
{"title": "nosaukums", "goal": "mērķi, katrs savā rindā", "pages": [lapas]}

Lapa: {"title": "virsraksts", "blocks": [bloki]}. Pēc izvēles:
- "layout": "columns" (bloki divās kolonnās slaidā);
- "visibleIn": ["training"] (tikai skolēna failā, piemēram, garāki uzdevumi) vai ["presentation"] (tikai slaidos).

Bloki:
- {"type": "text", "markdown": "..."}: Markdown ar sarakstiem, tabulām, **treknrakstu** un ### virsrakstiem. Bez attēliem un saitēm.
- {"type": "formula", "latex": "..."}: viena formula KaTeX LaTeX bez $ zīmēm. Vairākas rindas atdala ar \\\\.
- {"type": "quiz", "question": "...", "options": ["...", "..."], "correct": 0, "explanation": "..."}: jautājums ar vienu pareizu atbildi. "correct" ir pareizā varianta numurs, skaitot no 0. Pareizo atbildi neliec vienmēr pirmo.
- {"type": "model", "model": "id", "config": {...}, "locked": [...], "ranges": {...}}: interaktīvs modelis, kurā skolēns maina parametrus un uzreiz redz rezultātu. "locked" un "ranges" nav obligāti.
- {"type": "sql", "task": "...", "setup": "CREATE TABLE ...; INSERT ...;", "query": "...", "solution": "SELECT ..."}: SQLite vaicājuma uzdevums. "setup" izveido un aizpilda datubāzi, "solution" ir pareizais vaicājums, ar kuru Heron salīdzina skolēna rezultātu. "query" (sākuma teksts) nav obligāts. Tikai IT tēmām.
- {"type": "code", "language": "javascript", "task": "...", "code": "...", "expected": "..."}: JavaScript programma, kas izvada ar console.log. "expected" ir precīza gaidītā izvade, "code" ir sākuma teksts. Tikai IT tēmām.
- {"type": "teacherNote", "markdown": "..."}: piezīme skolotājam, redzama tikai prezentētāja logā.

Kā veidot:
- Nodarbība ilgst ${minutes} minūtes; vajag apmēram ${pagesFor(minutes)} lapas.
- Katrai lapai jāietilpst vienā slaidā: īss teksts (līdz 6 saraksta punktiem) un viena formula, modelis vai jautājums. Garu tekstu sadali vairākās lapās.
- Lapā ar modeli liec modeli un ne vairāk kā vienu īsu teksta bloku: slaidā teksts ir blakus modelim. Tekstā pasaki, ko skolēnam mainīt un ko vērot.
- Sāc ar to, kāpēc tēma ir vajadzīga praksē. Beigās liec 2–4 jautājumus pašpārbaudei.
- Mērķus raksti kā darbības, ko skolēns prot pēc nodarbības ("Skolēns aprēķina ...").
- Raksti latviski ar pareiziem terminiem un mērvienībām SI sistēmā. Pārbaudi skaitļus un formulas. Neizdomā avotus, standartus vai vēsturiskus faktus.
- Bloku "id" un lapu "id" neraksti: tos pievieno Heron.

${modelSection(allowed)}

Paraugs (bez modeļa):
${JSON.stringify(EXAMPLE, null, 2)}

Atbildi tikai ar JSON objektu bez paskaidrojumiem un bez \`\`\`.

Tēma: ${topic.trim()}${details?.trim() ? `\n\nSkolotāja piezīmes:\n${details.trim()}` : ''}`;
}

/** The answer was not accepted; the AI gets the issues and tries once more. */
export function repairPrompt(
  prompt: string,
  answer: string,
  issues: readonly LessonIssue[],
): string {
  const list = issues.map(({ path, message }) => `- ${path}: ${message}`).join('\n');
  return `${prompt}\n\nTava iepriekšējā atbilde:\n${answer}\n\nHeron to nepieņēma šo kļūdu dēļ:\n${list}\n\nIzlabo tās un atbildi ar visu JSON objektu vēlreiz.`;
}

export type DraftResult = { ok: true; lesson: Lesson } | { ok: false; issues: LessonIssue[] };
export type DraftAuthor = { author: string; today: string };

/** Text as an id: "Ievads PID regulēšanā" → "ievads-pid-regulesana". */
const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The content from the AI with everything that Heron itself adds. */
function toLesson(content: Record<string, unknown>, { author, today }: DraftAuthor): unknown {
  let blockCount = 0;
  const pages = Array.isArray(content['pages'])
    ? content['pages'].map((page: unknown, p) => {
        if (!isObject(page)) return page;
        const blocks = Array.isArray(page['blocks'])
          ? page['blocks'].map((block: unknown) => {
              if (!isObject(block)) return block;
              const { id: _id, version: _version, ...rest } = block;
              return {
                id: `bloks-${++blockCount}`,
                ...rest,
                ...(rest['type'] === 'model' && { version: 1 }),
              };
            })
          : page['blocks'];
        const { id: _id, ...rest } = page;
        return { id: `lapa-${p + 1}`, ...rest, blocks };
      })
    : content['pages'];
  const title = typeof content['title'] === 'string' ? content['title'] : '';
  const {
    $schema: _schema,
    schemaVersion: _version,
    id: _id,
    meta: _meta,
    language: _language,
    date: _date,
    titleSlide: _titleSlide,
    ...rest
  } = content;
  return {
    schemaVersion: 0,
    id: slugify(title) || slugify(t('title')),
    ...rest,
    date: today,
    titleSlide: { layout: 'dark' },
    language: 'lv',
    meta: {
      authors: [author],
      rightsHolder: author,
      license: 'CC-BY-SA-4.0',
      createdAt: today,
    },
    pages,
  };
}

/**
 * The lesson from an answer, or what is wrong with it. An empty name of the author is not the
 * fault of the AI, so it does not stop the draft: the editor asks for it later.
 */
export function draftFromAnswer(answer: string, author: DraftAuthor): DraftResult {
  if (answer.length > DRAFT_LIMITS.answer) return { ok: false, issues: [issue(t('tooLong'))] };
  let content: unknown;
  try {
    content = jsonFromAnswer(answer);
  } catch {
    return { ok: false, issues: [issue(t('noJson'))] };
  }
  if (!isObject(content)) return { ok: false, issues: [issue(t('notObject'))] };
  const lesson = toLesson(content, author);
  const result = validateLesson(lesson);
  if (result.ok) return result;
  const issues = result.issues.filter(({ path }) => !path.startsWith('meta.'));
  return issues.length > 0 ? { ok: false, issues } : { ok: true, lesson: lesson as Lesson };
}

const issue = (message: string): LessonIssue => ({ path: '', message });
