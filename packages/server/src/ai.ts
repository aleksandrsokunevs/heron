import type { DatabaseSync } from 'node:sqlite';
import {
  AiError,
  DRAFT_MODELS,
  draftFromAnswer,
  lessonPrompt,
  repairPrompt,
  type AiProvider,
} from '@heron/ai';
import { Refusal } from './database.ts';
import type { AiStatus, DraftAnswer, DraftRequestInput, ModelChoice, User } from './types.ts';

/** The date in Latvia, which is when the day of a teacher begins. */
export const today = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Riga' }).format(date);

/** Lesson drafts from an AI. The key stays on the server; each person has a daily limit. */
export class AiDrafts {
  private readonly db: DatabaseSync;
  private readonly provider: AiProvider | null;
  private readonly limit: number;
  /** People whose draft is being made: one at a time each. */
  private readonly working = new Set<string>();

  constructor(db: DatabaseSync, provider: AiProvider | null, limit: number) {
    this.db = db;
    this.provider = provider;
    this.limit = limit;
  }

  private used(user: string): number {
    const row = this.db
      .prepare('SELECT count FROM ai_usage WHERE user_id = ? AND day = ?')
      .get(user, today()) as { count: number } | undefined;
    return row?.count ?? 0;
  }

  status(user: string): AiStatus {
    return {
      available: this.provider !== null,
      provider: this.provider?.name ?? '',
      remaining: Math.max(0, this.limit - this.used(user)),
      limit: this.limit,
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

  async lesson(
    user: User,
    choice: ModelChoice,
    { topic, details, minutes }: DraftRequestInput,
    signal?: AbortSignal,
  ): Promise<DraftAnswer> {
    const { provider } = this;
    if (!provider) throw new Refusal('unavailable');
    if (this.working.has(user.id)) throw new Refusal('busy');
    if (this.used(user.id) >= this.limit) throw new Refusal('limit');
    this.working.add(user.id);
    this.count(user.id);
    try {
      const models = DRAFT_MODELS.filter((id) => !choice.hidden.includes(id));
      const prompt = lessonPrompt({ topic, details, minutes, models });
      const author = { author: user.name, today: today() };
      const ask = (text: string) =>
        provider.generate(text, { json: true, ...(signal && { signal }) });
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
      this.working.delete(user.id);
    }
  }
}
