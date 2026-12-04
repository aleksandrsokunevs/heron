import type { DatabaseSync } from 'node:sqlite';
import { newId, now, transaction } from './database.ts';
import type {
  Feedback,
  FeedbackKind,
  FeedbackStatus,
  FeedbackText,
  NewFeedback,
  User,
} from './types.ts';

type Row = {
  id: string;
  author_id: string;
  author: string;
  kind: FeedbackKind;
  status: FeedbackStatus;
  page: NewFeedback['page'];
  browser: string;
  created_at: string;
  unread_author: number;
  unread_admin: number;
};
type MessageRow = {
  feedback_id: string;
  author_id: string | null;
  author: string | null;
  text: string;
  created_at: string;
};

/** What people say about Heron. A person sees their own, an administrator sees all of it. */
export class FeedbackBox {
  private readonly db: DatabaseSync;
  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** What has changed last is first. */
  list(reader: User): Feedback[] {
    const visible = 'WHERE :admin = 1 OR feedback.author_id = :id';
    const who = { admin: reader.admin ? 1 : 0, id: reader.id };
    const rows = this.db
      .prepare(
        `SELECT feedback.*, users.name AS author FROM feedback
         JOIN users ON users.id = feedback.author_id ${visible}
         ORDER BY feedback.updated_at DESC, feedback.rowid DESC`,
      )
      .all(who) as Row[];
    const messages = this.db
      .prepare(
        `SELECT m.*, users.name AS author FROM feedback_messages m
         JOIN feedback ON feedback.id = m.feedback_id
         LEFT JOIN users ON users.id = m.author_id ${visible} ORDER BY m.id`,
      )
      .all(who) as MessageRow[];
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status,
      page: row.page,
      browser: row.browser,
      createdAt: row.created_at,
      author: row.author,
      mine: row.author_id === reader.id,
      unread: this.isUnread(row, reader),
      messages: messages
        .filter((message) => message.feedback_id === row.id)
        .map((message): FeedbackText => ({
          author: message.author ?? '',
          mine: message.author_id === reader.id,
          text: message.text,
          createdAt: message.created_at,
        })),
    }));
  }

  private isUnread(row: Pick<Row, 'author_id' | 'unread_admin' | 'unread_author'>, reader: User) {
    const own = row.author_id === reader.id && row.unread_author === 1;
    return own || (reader.admin && row.unread_admin === 1);
  }

  unread(reader: User): number {
    const rows = this.db
      .prepare(
        `SELECT author_id, unread_author, unread_admin FROM feedback
         WHERE unread_author = 1 OR unread_admin = 1`,
      )
      .all() as Pick<Row, 'author_id' | 'unread_admin' | 'unread_author'>[];
    return rows.filter((row) => this.isUnread(row, reader)).length;
  }

  add(author: User, { kind, text, page }: NewFeedback, browser: string): string {
    return transaction(this.db, () => {
      const id = newId();
      const at = now();
      this.db
        .prepare(
          `INSERT INTO feedback
             (id, author_id, kind, page, browser, created_at, updated_at, unread_admin)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, author.id, kind, page, browser, at, at, author.admin ? 0 : 1);
      this.write(id, author, text, at);
      return id;
    });
  }

  private write(id: string, author: User, text: string, at: string): void {
    this.db
      .prepare(
        'INSERT INTO feedback_messages (feedback_id, author_id, text, created_at) VALUES (?, ?, ?, ?)',
      )
      .run(id, author.id, text, at);
  }

  /** The author of the feedback, if the reader may see it. */
  private authorOf(id: string, reader: User): string | null {
    const row = this.db.prepare('SELECT author_id FROM feedback WHERE id = ?').get(id);
    const author = row?.['author_id'] as string | undefined;
    return author !== undefined && (reader.admin || author === reader.id) ? author : null;
  }

  private touch(id: string, byAuthor: boolean, at: string): void {
    this.db
      .prepare(
        `UPDATE feedback SET updated_at = ?, ${byAuthor ? 'unread_admin' : 'unread_author'} = 1
         WHERE id = ?`,
      )
      .run(at, id);
  }

  reply(id: string, writer: User, text: string): boolean {
    return transaction(this.db, () => {
      const author = this.authorOf(id, writer);
      if (author === null) return false;
      const at = now();
      this.write(id, writer, text, at);
      // An administrator who writes about their own feedback has nobody to tell.
      if (author !== writer.id || !writer.admin) this.touch(id, author === writer.id, at);
      return true;
    });
  }

  setStatus(id: string, status: FeedbackStatus, admin: User): boolean {
    return transaction(this.db, () => {
      const author = this.authorOf(id, admin);
      if (author === null) return false;
      this.db.prepare('UPDATE feedback SET status = ? WHERE id = ?').run(status, id);
      if (author !== admin.id) this.touch(id, false, now());
      return true;
    });
  }

  markRead(id: string, reader: User): boolean {
    const author = this.authorOf(id, reader);
    if (author === null) return false;
    if (reader.admin) this.db.prepare('UPDATE feedback SET unread_admin = 0 WHERE id = ?').run(id);
    if (author === reader.id) {
      this.db.prepare('UPDATE feedback SET unread_author = 0 WHERE id = ?').run(id);
    }
    return true;
  }

  remove(id: string, reader: User): boolean {
    if (this.authorOf(id, reader) === null) return false;
    this.db.prepare('DELETE FROM feedback WHERE id = ?').run(id);
    return true;
  }
}
