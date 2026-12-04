import { createHash } from 'node:crypto';
import { mkdirSync, openSync, readSync, closeSync, rmSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { newId, now, Refusal } from './database.ts';
import {
  extensionOf,
  FILE_TYPES,
  MAX_FILE_SIZE,
  type FileExtension,
  type Source,
  type SourceChange,
  type SourceKind,
} from './types.ts';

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
  owner_id: string | null;
  shared: number;
  owner: string | null;
};

const fromRow = (row: Row, reader: string): Source => ({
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
  shared: row.shared === 1,
  mine: row.owner_id === reader,
  owner: row.owner ?? '',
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

const SELECT = `SELECT sources.*, users.name AS owner FROM sources
  LEFT JOIN users ON users.id = owner_id`;

/**
 * Sources: their descriptions in the database and the files in a folder, named by the id of their
 * source. A person sees their own and those that others share, and changes only their own.
 */
export class Sources {
  private readonly db: DatabaseSync;
  private readonly files: string;
  private readonly incoming: string;

  constructor(db: DatabaseSync, folder: string) {
    this.db = db;
    this.files = join(folder, 'files');
    this.incoming = join(folder, 'incoming');
    // Uploads that were interrupted by a restart.
    rmSync(this.incoming, { recursive: true, force: true });
    for (const path of [this.files, this.incoming]) mkdirSync(path, { recursive: true });
  }

  /** Newest first. */
  list(reader: string): Source[] {
    const rows = this.db.prepare(
      `${SELECT} WHERE owner_id = ? OR shared = 1 ORDER BY sources.created_at DESC, sources.rowid DESC`,
    );
    return (rows.all(reader) as Row[]).map((row) => fromRow(row, reader));
  }

  get(reader: string, id: string): Source | null {
    const row = this.db
      .prepare(`${SELECT} WHERE sources.id = ? AND (owner_id = ? OR shared = 1)`)
      .get(id, reader) as Row | undefined;
    return row ? fromRow(row, reader) : null;
  }

  filePath(id: string): string {
    return join(this.files, id);
  }

  addLink(owner: string, url: string, title?: string): Source {
    const id = newId();
    const at = now();
    this.db
      .prepare(
        `INSERT INTO sources (id, kind, title, url, created_at, updated_at, owner_id)
         VALUES (?, 'link', ?, ?, ?, ?, ?)`,
      )
      .run(id, title || url.replace(/^https?:\/\/(www\.)?|\/$/gi, ''), url, at, at, owner);
    return this.need(owner, id);
  }

  /** Saves a file. A person keeps the same content once: then the source that has it is returned. */
  async addFile(
    owner: string,
    name: string,
    content: AsyncIterable<Uint8Array>,
  ): Promise<{ source: Source; added: boolean }> {
    const extension = extensionOf(name);
    if (!extension) throw new Refusal('type');
    const id = newId();
    const incoming = join(this.incoming, id);
    try {
      const { hash, size } = await this.receive(incoming, content);
      if (size === 0) throw new Refusal('empty');
      const signature = SIGNATURES[extension];
      if (signature && !signature.test(firstBytes(incoming))) throw new Refusal('content');

      const same = this.withHash(owner, hash);
      if (same) return { source: same, added: false };

      const { kind, mediaType } = FILE_TYPES[extension];
      const at = now();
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
               (id, kind, file_name, media_type, size, hash, title, created_at, updated_at, owner_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(id, kind, name, mediaType, size, hash, title, at, at, owner);
      } catch (error) {
        // The same file sent twice at the same time.
        await rm(this.filePath(id), { force: true });
        const first = this.withHash(owner, hash);
        if (first) return { source: first, added: false };
        throw error;
      }
      return { source: this.need(owner, id), added: true };
    } finally {
      await rm(incoming, { force: true });
    }
  }

  private withHash(owner: string, hash: string): Source | null {
    const row = this.db.prepare(`${SELECT} WHERE owner_id = ? AND hash = ?`).get(owner, hash) as
      Row | undefined;
    return row ? fromRow(row, owner) : null;
  }

  private async receive(path: string, content: AsyncIterable<Uint8Array>) {
    const hash = createHash('sha256');
    const file = await open(path, 'w');
    let size = 0;
    try {
      for await (const part of content) {
        size += part.byteLength;
        if (size > MAX_FILE_SIZE) throw new Refusal('size');
        hash.update(part);
        await file.writeFile(part);
      }
    } finally {
      await file.close();
    }
    return { hash: hash.digest('hex'), size };
  }

  update(owner: string, id: string, change: SourceChange): Source | null {
    const source = this.get(owner, id);
    if (!source) return null;
    if (!source.mine) throw new Refusal('forbidden');
    const next = Object.assign({}, source, change);
    this.db
      .prepare(
        `UPDATE sources SET title = ?, author = ?, rights_holder = ?, license = ?, origin = ?,
           url = ?, notes = ?, tags = ?, shared = ?, updated_at = ? WHERE id = ?`,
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
        next.shared ? 1 : 0,
        now(),
        id,
      );
    return this.need(owner, id);
  }

  async remove(owner: string, id: string): Promise<boolean> {
    const source = this.get(owner, id);
    if (!source) return false;
    if (!source.mine) throw new Refusal('forbidden');
    this.db.prepare('DELETE FROM sources WHERE id = ?').run(id);
    await this.removeFiles([id]);
    return true;
  }

  async removeFiles(ids: readonly string[]): Promise<void> {
    await Promise.all(ids.map((id) => rm(this.filePath(id), { force: true })));
  }

  private need(reader: string, id: string): Source {
    const source = this.get(reader, id);
    if (!source) throw new Error(`Source ${id} is gone`);
    return source;
  }
}
