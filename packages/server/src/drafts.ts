import type { DatabaseSync } from 'node:sqlite';
import { now, Refusal, transaction } from './database.ts';
import type { StoredDraft } from './types.ts';

type Row = { id: string; lesson: string; version: number; updated_at: string };

const fromRow = ({ id, lesson, version, updated_at }: Row): StoredDraft => ({
  id,
  version,
  updatedAt: updated_at,
  lesson: JSON.parse(lesson) as unknown,
});

/** Drafts of lessons. Only their owner can see them. */
export class Drafts {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** Newest first. */
  list(owner: string): StoredDraft[] {
    const rows = this.db
      .prepare('SELECT * FROM drafts WHERE owner_id = ? ORDER BY updated_at DESC, rowid DESC')
      .all(owner) as Row[];
    return rows.map(fromRow);
  }

  get(owner: string, id: string): StoredDraft | null {
    const row = this.db
      .prepare('SELECT * FROM drafts WHERE id = ? AND owner_id = ?')
      .get(id, owner) as Row | undefined;
    return row ? fromRow(row) : null;
  }

  /**
   * `version` is the one that was changed, 0 for a new draft. If the draft is a newer one by now,
   * nothing is saved, because that would undo what was written in another window.
   */
  save(owner: string, id: string, version: number, lesson: unknown) {
    return transaction(this.db, () => {
      const stored = this.db
        .prepare('SELECT version FROM drafts WHERE id = ? AND owner_id = ?')
        .get(id, owner) as { version: number } | undefined;
      if (!stored && version > 0) throw new Refusal('missing');
      if ((stored?.version ?? 0) !== version) throw new Refusal('conflict');
      const updatedAt = now();
      const { changes } = this.db
        .prepare(
          `INSERT INTO drafts (id, owner_id, lesson, version, updated_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET lesson = excluded.lesson, version = excluded.version,
             updated_at = excluded.updated_at WHERE owner_id = excluded.owner_id`,
        )
        .run(id, owner, JSON.stringify(lesson), version + 1, updatedAt);
      // The id belongs to a draft of someone else.
      if (Number(changes) === 0) throw new Refusal('conflict');
      return { version: version + 1, updatedAt };
    });
  }

  remove(owner: string, id: string): boolean {
    const { changes } = this.db
      .prepare('DELETE FROM drafts WHERE id = ? AND owner_id = ?')
      .run(id, owner);
    return Number(changes) > 0;
  }
}
