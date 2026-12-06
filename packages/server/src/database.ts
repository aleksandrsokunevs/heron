import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ServerProblem } from './types.ts';

/** A refusal that the site explains to the person. */
export class Refusal extends Error {
  readonly problem: ServerProblem;
  constructor(problem: ServerProblem) {
    super(problem);
    this.problem = problem;
  }
}

const SOURCE_COLUMNS = `id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    file_name TEXT,
    media_type TEXT,
    size INTEGER,`;
const SOURCE_DESCRIPTION = `title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    rights_holder TEXT NOT NULL DEFAULT '',
    license TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL`;

/** Steps are never changed after a release; a new one is added at the end. */
export const MIGRATIONS = [
  `CREATE TABLE sources (
    ${SOURCE_COLUMNS}
    hash TEXT UNIQUE,
    ${SOURCE_DESCRIPTION}
  ) STRICT`,

  // Accounts. Sources from before have no owner until the first administrator signs in.
  `CREATE TABLE users (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    admin INTEGER NOT NULL,
    blocked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    seen_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE owned_sources (
    ${SOURCE_COLUMNS}
    hash TEXT,
    ${SOURCE_DESCRIPTION},
    owner_id TEXT REFERENCES users,
    shared INTEGER NOT NULL DEFAULT 0,
    UNIQUE (owner_id, hash)
  ) STRICT;
  INSERT INTO owned_sources
    (id, kind, file_name, media_type, size, hash, title, author, rights_holder, license, origin,
     url, notes, tags, created_at, updated_at)
    SELECT id, kind, file_name, media_type, size, hash, title, author, rights_holder, license,
      origin, url, notes, tags, created_at, updated_at FROM sources ORDER BY rowid;
  DROP TABLE sources;
  ALTER TABLE owned_sources RENAME TO sources;
  CREATE TABLE drafts (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    lesson TEXT NOT NULL,
    version INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE feedback (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    page TEXT NOT NULL,
    browser TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    unread_author INTEGER NOT NULL DEFAULT 0,
    unread_admin INTEGER NOT NULL DEFAULT 1
  ) STRICT;
  CREATE TABLE feedback_messages (
    id INTEGER PRIMARY KEY,
    feedback_id TEXT NOT NULL REFERENCES feedback ON DELETE CASCADE,
    author_id TEXT REFERENCES users ON DELETE SET NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX feedback_messages_of ON feedback_messages (feedback_id)`,

  // The library of models: files without code, and which models each person wants in the editor.
  `CREATE TABLE models (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    file TEXT NOT NULL,
    shared INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE user_settings (
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (user_id, name)
  ) STRICT`,

  // How many lesson drafts each person has asked an AI for on each day.
  `CREATE TABLE ai_usage (
    user_id TEXT NOT NULL REFERENCES users ON DELETE CASCADE,
    day TEXT NOT NULL,
    count INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
  ) STRICT`,
];

export function openDatabase(folder: string): DatabaseSync {
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(join(folder, 'heron.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON');
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  MIGRATIONS.slice(version).forEach((step, index) => {
    db.exec(`BEGIN; ${step}; PRAGMA user_version = ${version + index + 1}; COMMIT`);
  });
  return db;
}

/** Everything or nothing. Nothing inside may wait, because there is one connection. */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const newId = () => randomBytes(8).toString('hex');
export const now = () => new Date().toISOString();
