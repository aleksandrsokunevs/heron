// SQLite (sql.js) for the SQL block. The player itself does not carry it: the exporter puts the
// engine into the file only when the lesson has an SQL block, and the editor preview provides it.
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';

export const SQLITE_ELEMENT_ID = 'heron-sqlite';
/** Results longer than this are cut, so that a careless query does not stop the page. */
export const MAX_ROWS = 200;

/** `initSqlJs` of sql.js. */
export type Init = (config: { wasmBinary: ArrayBuffer }) => Promise<SqlJsStatic>;
export type Sources = { init: Init; wasm: () => Promise<ArrayBuffer | Uint8Array> };

/** The script of sql.js defines this function on the page. */
export const pageInit = (): Init | undefined => (globalThis as { initSqlJs?: Init }).initSqlJs;

export const decodeBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));

let provided: Sources | null = null;
let engine: Promise<SqlJsStatic> | null = null;

/** The editor preview, which has no embedded engine, provides it here. */
export function provideSqlite(sources: Sources): void {
  provided = sources;
  engine = null;
}

/** What the exporter put into the file: the script of sql.js and the WASM in base64. */
function embedded(): Sources | null {
  const init = pageInit();
  const data = globalThis.document?.getElementById(SQLITE_ELEMENT_ID)?.textContent;
  if (!init || !data) return null;
  return { init, wasm: async () => decodeBase64(data) };
}

export function loadSqlite(): Promise<SqlJsStatic> {
  engine ??= (async () => {
    const sources = provided ?? embedded();
    if (!sources) throw new Error('SQLite is not in this file');
    const wasmBinary = await sources.wasm();
    return sources.init({ wasmBinary: wasmBinary as ArrayBuffer });
  })();
  // A failed load can be tried again.
  engine.catch(() => (engine = null));
  return engine;
}

export type Table = { columns: string[]; rows: SqlValue[][]; cut: boolean };
export type QueryResult =
  { ok: true; table: Table | null; changes: number } | { ok: false; error: string };

const tableOf = (db: Database, query: string): { table: Table | null } => {
  const results = db.exec(query);
  const last = results.at(-1);
  if (!last) return { table: null };
  return {
    table: {
      columns: last.columns,
      rows: last.values.slice(0, MAX_ROWS),
      cut: last.values.length > MAX_ROWS,
    },
  };
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A fresh database from `setup` for every query, so that nothing a learner does stays. */
export function runQuery(SQL: SqlJsStatic, setup: string, query: string): QueryResult {
  const db = new SQL.Database();
  try {
    db.exec(setup);
    const before = db.exec('SELECT total_changes()')[0]?.values[0]?.[0] as number;
    const { table } = tableOf(db, query);
    const after = db.exec('SELECT total_changes()')[0]?.values[0]?.[0] as number;
    return { ok: true, table, changes: after - before };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  } finally {
    db.close();
  }
}

/** Problems of the prepared database itself, for the author. */
export function checkSetup(SQL: SqlJsStatic, setup: string): string | null {
  const db = new SQL.Database();
  try {
    db.exec(setup);
    return null;
  } catch (error) {
    return messageOf(error);
  } finally {
    db.close();
  }
}

export type TableInfo = { name: string; columns: string[]; rows: number };

/** The tables of the prepared database, so that a learner knows what there is to ask. */
export function describeTables(SQL: SqlJsStatic, setup: string): TableInfo[] {
  const db = new SQL.Database();
  try {
    db.exec(setup);
    const names = (db.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
    )[0]?.values ?? []) as [string][];
    return names.map(([name]) => {
      const quoted = `"${name.replace(/"/g, '""')}"`;
      const columns = (db.exec(`PRAGMA table_info(${quoted})`)[0]?.values ?? []).map(
        (row) => row[1] as string,
      );
      const rows = db.exec(`SELECT count(*) FROM ${quoted}`)[0]?.values[0]?.[0] as number;
      return { name, columns, rows };
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export type Verdict = { same: true } | { same: false; reason: 'columns' | 'rows' | 'values' };

/**
 * Compares the result of the learner with that of the solution. Column names may differ; the order
 * of rows matters only if the solution sorts them.
 */
export function compareResults(
  actual: Table | null,
  expected: Table | null,
  solution: string,
): Verdict {
  const columns = (t: Table | null) => t?.columns.length ?? 0;
  if (columns(actual) !== columns(expected)) return { same: false, reason: 'columns' };
  const rows = (t: Table | null) => (t?.rows ?? []).map((row) => JSON.stringify(row));
  const [a, b] = [rows(actual), rows(expected)];
  if (a.length !== b.length) return { same: false, reason: 'rows' };
  const ordered = /\border\s+by\b/i.test(solution);
  const [x, y] = ordered ? [a, b] : [[...a].sort(), [...b].sort()];
  return x.every((row, i) => row === y[i]) ? { same: true } : { same: false, reason: 'values' };
}
