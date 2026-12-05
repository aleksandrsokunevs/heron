// Vitest 5 loses this import when a type-only import of node:sqlite comes first.
import { checkModelFile } from '@heron/models/custom';
import type { DatabaseSync } from 'node:sqlite';
import { newId, now, Refusal, transaction } from './database.ts';
import type { ModelChoice, ModelLibrary, StoredModel } from './types.ts';

type Row = {
  id: string;
  owner_id: string;
  file: string;
  shared: number;
  created_at: string;
  updated_at: string;
  owner: string | null;
};

const fromRow = (row: Row, reader: string): StoredModel => ({
  id: row.id,
  file: JSON.parse(row.file) as unknown,
  shared: row.shared === 1,
  mine: row.owner_id === reader,
  owner: row.owner ?? '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const SELECT = `SELECT models.*, users.name AS owner FROM models
  LEFT JOIN users ON users.id = owner_id`;
const NO_CHOICE: ModelChoice = { hidden: [], picked: [] };

/** A file is kept only when it is valid and passes its own tests. */
function checked(file: unknown): string {
  if (!checkModelFile(file).ok) throw new Refusal('content');
  return JSON.stringify(file);
}

/** Models of the library. Like sources: private to the owner until shared, and only the owner changes them. */
export class Models {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  library(reader: string): ModelLibrary {
    const rows = this.db
      .prepare(
        `${SELECT} WHERE owner_id = ? OR shared = 1 ORDER BY models.created_at DESC, models.rowid DESC`,
      )
      .all(reader) as Row[];
    return { models: rows.map((row) => fromRow(row, reader)), choice: this.choice(reader) };
  }

  private mine(owner: string, id: string): StoredModel {
    const row = this.db.prepare(`${SELECT} WHERE models.id = ? AND owner_id = ?`).get(id, owner) as
      Row | undefined;
    if (!row) throw new Refusal('missing');
    return fromRow(row, owner);
  }

  /** A new model is also picked for the menu of its owner. */
  add(owner: string, file: unknown, shared = false): StoredModel {
    const text = checked(file);
    return transaction(this.db, () => {
      const id = newId();
      const at = now();
      this.db
        .prepare(
          'INSERT INTO models (id, owner_id, file, shared, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(id, owner, text, shared ? 1 : 0, at, at);
      const choice = this.choice(owner);
      this.saveChoice(owner, { ...choice, picked: [...choice.picked, id] });
      return this.mine(owner, id);
    });
  }

  replace(owner: string, id: string, file: unknown, shared?: boolean): StoredModel {
    const text = checked(file);
    const before = this.mine(owner, id);
    this.db
      .prepare(
        'UPDATE models SET file = ?, shared = ?, updated_at = ? WHERE id = ? AND owner_id = ?',
      )
      .run(text, (shared ?? before.shared) ? 1 : 0, now(), id, owner);
    return this.mine(owner, id);
  }

  share(owner: string, id: string, shared: boolean): StoredModel {
    this.mine(owner, id);
    this.db
      .prepare('UPDATE models SET shared = ?, updated_at = ? WHERE id = ? AND owner_id = ?')
      .run(shared ? 1 : 0, now(), id, owner);
    return this.mine(owner, id);
  }

  /** Lessons keep their own copy of the file, so nothing else breaks. */
  remove(owner: string, id: string): boolean {
    const { changes } = this.db
      .prepare('DELETE FROM models WHERE id = ? AND owner_id = ?')
      .run(id, owner);
    return Number(changes) > 0;
  }

  choice(user: string): ModelChoice {
    const row = this.db
      .prepare("SELECT value FROM user_settings WHERE user_id = ? AND name = 'models'")
      .get(user) as { value: string } | undefined;
    return row ? (JSON.parse(row.value) as ModelChoice) : NO_CHOICE;
  }

  saveChoice(user: string, choice: ModelChoice): void {
    const unique = { hidden: [...new Set(choice.hidden)], picked: [...new Set(choice.picked)] };
    this.db
      .prepare(
        `INSERT INTO user_settings (user_id, name, value) VALUES (?, 'models', ?)
         ON CONFLICT (user_id, name) DO UPDATE SET value = excluded.value`,
      )
      .run(user, JSON.stringify(unique));
  }
}
