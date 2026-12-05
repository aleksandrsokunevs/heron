import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { newId, now, transaction } from './database.ts';
import type { Account, User } from './types.ts';

/** After this the person signs in again, and the groups are checked again. */
export const SESSION_DAYS = 7;

/** What the identity provider says about a person. */
export type Identity = { subject: string; name: string; email: string; admin: boolean };

type Row = {
  id: string;
  name: string;
  email: string;
  admin: number;
  blocked: number;
  created_at: string;
  seen_at: string;
};

const fromRow = ({ id, name, email, admin }: Row): User => ({
  id,
  name,
  email,
  admin: admin === 1,
});

/** The database has only this, so a copy of it lets nobody in. */
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

export class Accounts {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** Makes the account at the first sign-in. Null if an administrator has blocked the person. */
  enter({ subject, name, email, admin }: Identity): User | null {
    return transaction(this.db, () => {
      const row = this.db
        .prepare(
          `INSERT INTO users (id, subject, name, email, admin, created_at, seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (subject) DO UPDATE SET
             name = excluded.name, email = excluded.email, admin = excluded.admin,
             seen_at = excluded.seen_at
           RETURNING *`,
        )
        .get(newId(), subject, name, email, admin ? 1 : 0, now(), now()) as Row;
      if (row.blocked) return null;
      if (admin) this.giveSources(null, row.id);
      return fromRow(row);
    });
  }

  startSession(user: User): { token: string; seconds: number } {
    const token = randomBytes(32).toString('base64url');
    const seconds = SESSION_DAYS * 24 * 60 * 60;
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
    this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hashOf(token), user.id, new Date(Date.now() + seconds * 1000).toISOString());
    return { token, seconds };
  }

  endSession(token: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashOf(token));
  }

  bySession(token: string): User | null {
    const row = this.db
      .prepare(
        `SELECT users.* FROM sessions JOIN users ON users.id = user_id
         WHERE token_hash = ? AND expires_at > ? AND blocked = 0`,
      )
      .get(hashOf(token), now()) as Row | undefined;
    return row ? fromRow(row) : null;
  }

  list(): Account[] {
    const rows = this.db
      .prepare(
        `SELECT *,
           (SELECT count(*) FROM drafts WHERE owner_id = users.id) AS drafts,
           (SELECT count(*) FROM sources WHERE owner_id = users.id) AS sources
         FROM users ORDER BY name COLLATE NOCASE, created_at`,
      )
      .all() as (Row & { drafts: number; sources: number })[];
    return rows.map((row) => ({
      ...fromRow(row),
      blocked: row.blocked === 1,
      seenAt: row.seen_at,
      drafts: row.drafts,
      sources: row.sources,
    }));
  }

  /** A blocked person is signed out at once. */
  setBlocked(id: string, blocked: boolean): boolean {
    return transaction(this.db, () => {
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      const { changes } = this.db
        .prepare('UPDATE users SET blocked = ? WHERE id = ?')
        .run(blocked ? 1 : 0, id);
      return Number(changes) > 0;
    });
  }

  /**
   * Deletes the account with its drafts, feedback, private sources and models. Shared ones may be
   * used by others, so they go to `heir`. Returns the sources whose files are not needed any
   * more, or null if there is no such account.
   */
  remove(id: string, heir: string): string[] | null {
    return transaction(this.db, () => {
      this.giveSources(id, heir, true);
      this.db
        .prepare('UPDATE models SET owner_id = ? WHERE owner_id = ? AND shared = 1')
        .run(heir, id);
      const left = this.db.prepare('DELETE FROM sources WHERE owner_id = ? RETURNING id').all(id);
      const { changes } = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
      return Number(changes) > 0 ? left.map((row) => row['id'] as string) : null;
    });
  }

  private giveSources(from: string | null, to: string, onlyShared = false): void {
    this.db
      .prepare(
        // The new owner may have the same file already; without a hash both can stay.
        `UPDATE sources SET owner_id = :to, hash = CASE WHEN EXISTS
             (SELECT 1 FROM sources own WHERE own.owner_id = :to AND own.hash = sources.hash)
           THEN NULL ELSE hash END
         WHERE owner_id IS :from AND shared >= :least`,
      )
      .run({ from, to, least: onlyShared ? 1 : 0 });
  }
}
