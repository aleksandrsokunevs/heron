import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  AiError,
  DEFAULT_THINKING,
  DRAFT_MODELS,
  draftFromAnswer,
  lessonPrompt,
  repairPrompt,
  type AiProvider,
} from '@heron/ai';
import { GEMINI_MODEL } from '@heron/ai/gemini';
import { Refusal } from './database.ts';
import {
  aiSettingsSchema,
  type AiSettings,
  type AiSettingsView,
  type AiStatus,
  type DraftAnswer,
  type DraftRequestInput,
  type ModelChoice,
  type ServerProblem,
  type User,
} from './types.ts';

const DEFAULTS: AiSettings = { model: GEMINI_MODEL, thinking: DEFAULT_THINKING, dailyLimit: 20 };

/** How long a finished draft waits for the page that asked for it. */
const KEEP_JOB = 10 * 60_000;

type Job = {
  user: string;
  stop: AbortController;
  state: { working: true } | { answer: DraftAnswer } | { problem: ServerProblem };
};

/** The date in Latvia, which is when the day of a teacher begins. */
export const today = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Riga' }).format(date);

/** Lesson drafts from an AI. The key stays on the server; each person has a daily limit. */
export class AiDrafts {
  private readonly db: DatabaseSync;
  private readonly provider: AiProvider | null;
  /** From the settings of the server; an administrator can change them on the site. */
  private readonly defaults: AiSettings;
  /** People whose draft is being made: one at a time each. */
  private readonly working = new Set<string>();
  private readonly jobs = new Map<string, Job>();

  constructor(db: DatabaseSync, provider: AiProvider | null, defaults: Partial<AiSettings> = {}) {
    this.db = db;
    this.provider = provider;
    this.defaults = { ...DEFAULTS, ...defaults };
  }

  settings(): AiSettings {
    const row = this.db.prepare("SELECT value FROM settings WHERE name = 'ai'").get();
    const saved = aiSettingsSchema.safeParse(row && JSON.parse(row['value'] as string));
    return saved.success ? saved.data : this.defaults;
  }

  view(): AiSettingsView {
    return { settings: this.settings(), defaults: this.defaults, key: this.provider !== null };
  }

  saveSettings(settings: AiSettings): void {
    this.db
      .prepare("INSERT OR REPLACE INTO settings (name, value) VALUES ('ai', ?)")
      .run(JSON.stringify(settings));
  }

  private used(user: string): number {
    const row = this.db
      .prepare('SELECT count FROM ai_usage WHERE user_id = ? AND day = ?')
      .get(user, today()) as { count: number } | undefined;
    return row?.count ?? 0;
  }

  status(user: string): AiStatus {
    const limit = this.settings().dailyLimit;
    return {
      available: this.provider !== null,
      provider: this.provider?.name ?? '',
      remaining: Math.max(0, limit - this.used(user)),
      limit,
    };
  }

  /** Counted when asked, so that failures cannot be used to get around the limit. */
  private count(user: string): void {
    this.db
      .prepare(
        `INSERT INTO ai_usage (user_id, day, count) VALUES (?, ?, 1)
         ON CONFLICT (user_id, day) DO UPDATE SET count = count + 1`,
      )
      .run(user, today());
  }

  /** Refuses at once, or takes the place of the person for one draft and counts it. */
  private begin(user: string): AiProvider {
    const { provider } = this;
    if (!provider) throw new Refusal('unavailable');
    if (this.working.has(user)) throw new Refusal('busy');
    if (this.used(user) >= this.settings().dailyLimit) throw new Refusal('limit');
    this.working.add(user);
    this.count(user);
    return provider;
  }

  /** A draft from start to end, in one call. */
  async lesson(
    user: User,
    choice: ModelChoice,
    request: DraftRequestInput,
    signal?: AbortSignal,
  ): Promise<DraftAnswer> {
    return this.make(this.begin(user.id), user, choice, request, signal);
  }

  /**
   * Begins a draft in the background and gives its job. A whole lesson can take the AI longer
   * than a tunnel in front of the server keeps one request open, so the page asks for it again.
   */
  start(user: User, choice: ModelChoice, request: DraftRequestInput): string {
    const provider = this.begin(user.id);
    const id = randomUUID();
    const job: Job = { user: user.id, stop: new AbortController(), state: { working: true } };
    this.jobs.set(id, job);
    const finish = (state: Job['state']) => {
      job.state = state;
      // Nobody came for it: the page was closed.
      setTimeout(() => this.jobs.delete(id), KEEP_JOB).unref();
    };
    this.make(provider, user, choice, request, job.stop.signal).then(
      (answer) => finish({ answer }),
      (error: unknown) => {
        if (!(error instanceof Refusal)) console.error('AI:', error);
        finish({ problem: error instanceof Refusal ? error.problem : 'failed' });
      },
    );
    return id;
  }

  /** What has become of a job. A finished one stays a while, in case its answer got lost. */
  job(user: string, id: string): Job['state'] {
    const job = this.jobs.get(id);
    if (job?.user !== user) throw new Refusal('missing');
    return job.state;
  }

  cancel(user: string, id: string): boolean {
    const job = this.jobs.get(id);
    if (job?.user !== user) return false;
    job.stop.abort();
    this.jobs.delete(id);
    return true;
  }

  private async make(
    provider: AiProvider,
    user: User,
    choice: ModelChoice,
    { topic, details, minutes }: DraftRequestInput,
    signal?: AbortSignal,
  ): Promise<DraftAnswer> {
    const began = Date.now();
    try {
      const models = DRAFT_MODELS.filter((id) => !choice.hidden.includes(id));
      const prompt = lessonPrompt({ topic, details, minutes, models });
      const author = { author: user.name, today: today() };
      const { model, thinking } = this.settings();
      const ask = (text: string) =>
        provider.generate(text, { json: true, model, thinking, ...(signal && { signal }) });
      const answer = await ask(prompt);
      const first = draftFromAnswer(answer, author);
      if (first.ok) return { lesson: first.lesson };
      const repaired = await ask(repairPrompt(prompt, answer, first.issues));
      const second = draftFromAnswer(repaired, author);
      return second.ok ? { lesson: second.lesson } : { issues: second.issues, answer: repaired };
    } catch (error) {
      if (error instanceof AiError) {
        console.error(`AI: ${error.message}`);
        throw new Refusal(error.problem);
      }
      throw error;
    } finally {
      console.log(`AI: draft in ${Math.round((Date.now() - began) / 1000)} s`);
      this.working.delete(user.id);
    }
  }
}
