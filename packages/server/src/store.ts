import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, openSync, readSync, closeSync, rmSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  extensionOf,
  FILE_TYPES,
  MAX_FILE_SIZE,
  type FileExtension,
  type ServerProblem,
  type Source,
  type SourceChange,
  type SourceKind,
} from './types.ts';

export class SourceError extends Error {
  readonly problem: ServerProblem;
  constructor(problem: ServerProblem) {
    super(problem);
    this.problem = problem;
  }
}

/** Steps are never changed after a release; a new one is added at the end. */
const MIGRATIONS = [
  `CREATE TABLE sources (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    file_name TEXT,
    media_type TEXT,
    size INTEGER,
    hash TEXT UNIQUE,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    rights_holder TEXT NOT NULL DEFAULT '',
    license TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT`,
];

type Row = {
  id: string;
  kind: SourceKind;
  file_name: string | null;
  media_type: string | null;
  size: number | null;
  title: string;
  author: string;
  rights_holder: string;
  license: string;
  origin: string;
  url: string;
  notes: string;
  tags: string;
  created_at: string;
  updated_at: string;
};

const fromRow = (row: Row): Source => ({
  id: row.id,
  kind: row.kind,
  file:
    row.file_name === null
      ? null
      : { name: row.file_name, mediaType: row.media_type ?? '', size: row.size ?? 0 },
  title: row.title,
  author: row.author,
  rightsHolder: row.rights_holder,
  license: row.license,
  origin: row.origin,
  url: row.url,
  notes: row.notes,
  tags: JSON.parse(row.tags) as string[],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const ZIP = /^PK/;
/** First bytes of the formats that have them; a renamed file would only fail later, in the preview. */
const SIGNATURES: Partial<Record<FileExtension, RegExp>> = {
  pdf: /%PDF-/,
  png: /^\x89PNG/,
  jpg: /^\xff\xd8\xff/,
  jpeg: /^\xff\xd8\xff/,
  webp: /^RIFF[^]{4}WEBP/,
  gif: /^GIF8/,
  avif: /^[^]{4}ftypavi[fs]/,
  svg: /<svg[\s>]|<\?xml|<!--|<!DOCTYPE svg/i,
  epub: ZIP,
  docx: ZIP,
  xlsx: ZIP,
  pptx: ZIP,
};

function firstBytes(path: string): string {
  const file = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(1024);
    return buffer.toString('latin1', 0, readSync(file, buffer, 0, buffer.length, 0));
  } finally {
    closeSync(file);
  }
}

const newId = () => randomBytes(8).toString('hex');

/** Sources in one folder: a database and the files, named by the id of their source. */
export class SourceStore {
  private readonly db: DatabaseSync;
  private readonly files: string;
  private readonly incoming: string;

  constructor(folder: string) {
    this.files = join(folder, 'files');
    this.incoming = join(folder, 'incoming');
    // Uploads that were interrupted by a restart.
    rmSync(this.incoming, { recursive: true, force: true });
    for (const path of [this.files, this.incoming]) mkdirSync(path, { recursive: true });
    this.db = new DatabaseSync(join(folder, 'heron.db'));
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000');
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    MIGRATIONS.slice(version).forEach((step, index) => {
      this.db.exec(`BEGIN; ${step}; PRAGMA user_version = ${version + index + 1}; COMMIT`);
    });
  }

  close(): void {
    this.db.close();
  }

  /** Newest first. */
  list(): Source[] {
    const rows = this.db.prepare('SELECT * FROM sources ORDER BY created_at DESC, rowid DESC');
    return (rows.all() as Row[]).map(fromRow);
  }

  get(id: string): Source | null {
    const row = this.db.prepare('SELECT * FROM sources WHERE id = ?').get(id) as Row | undefined;
    return row ? fromRow(row) : null;
  }

  filePath(id: string): string {
    return join(this.files, id);
  }

  addLink(url: string, title?: string): Source {
    const id = newId();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO sources (id, kind, title, url, created_at, updated_at)
         VALUES (?, 'link', ?, ?, ?, ?)`,
      )
      .run(id, title || url.replace(/^https?:\/\/(www\.)?|\/$/gi, ''), url, now, now);
    return this.need(id);
  }

  /** Saves a file. The same content is kept once: then the source that has it is returned. */
  async addFile(
    name: string,
    content: AsyncIterable<Uint8Array>,
  ): Promise<{ source: Source; added: boolean }> {
    const extension = extensionOf(name);
    if (!extension) throw new SourceError('type');
    const id = newId();
    const incoming = join(this.incoming, id);
    try {
      const { hash, size } = await this.receive(incoming, content);
      if (size === 0) throw new SourceError('empty');
      const signature = SIGNATURES[extension];
      if (signature && !signature.test(firstBytes(incoming))) throw new SourceError('content');

      const same = this.db.prepare('SELECT * FROM sources WHERE hash = ?').get(hash);
      if (same) return { source: fromRow(same as Row), added: false };

      const { kind, mediaType } = FILE_TYPES[extension];
      const now = new Date().toISOString();
      const title =
        name
          .replace(/\.[^.]+$/, '')
          .replace(/_+/g, ' ')
          .trim() || name;
      await rename(incoming, this.filePath(id));
      try {
        this.db
          .prepare(
            `INSERT INTO sources
               (id, kind, file_name, media_type, size, hash, title, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(id, kind, name, mediaType, size, hash, title, now, now);
      } catch (error) {
        // The same file sent twice at the same time.
        await rm(this.filePath(id), { force: true });
        const first = this.db.prepare('SELECT * FROM sources WHERE hash = ?').get(hash);
        if (first) return { source: fromRow(first as Row), added: false };
        throw error;
      }
      return { source: this.need(id), added: true };
    } finally {
      await rm(incoming, { force: true });
    }
  }

  private async receive(path: string, content: AsyncIterable<Uint8Array>) {
    const hash = createHash('sha256');
    const file = await open(path, 'w');
    let size = 0;
    try {
      for await (const part of content) {
        size += part.byteLength;
        if (size > MAX_FILE_SIZE) throw new SourceError('size');
        hash.update(part);
        await file.writeFile(part);
      }
    } finally {
      await file.close();
    }
    return { hash: hash.digest('hex'), size };
  }

  update(id: string, change: SourceChange): Source | null {
    const source = this.get(id);
    if (!source) return null;
    const next = Object.assign({}, source, change);
    this.db
      .prepare(
        `UPDATE sources SET title = ?, author = ?, rights_holder = ?, license = ?, origin = ?,
           url = ?, notes = ?, tags = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        next.title,
        next.author,
        next.rightsHolder,
        next.license,
        next.origin,
        next.url,
        next.notes,
        JSON.stringify(next.tags),
        new Date().toISOString(),
        id,
      );
    return this.need(id);
  }

  async remove(id: string): Promise<boolean> {
    const { changes } = this.db.prepare('DELETE FROM sources WHERE id = ?').run(id);
    if (Number(changes) === 0) return false;
    await rm(this.filePath(id), { force: true });
    return true;
  }

  private need(id: string): Source {
    const source = this.get(id);
    if (!source) throw new Error(`Source ${id} is gone`);
    return source;
  }
}
