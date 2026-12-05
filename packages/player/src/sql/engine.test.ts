import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  checkSetup,
  compareResults,
  describeTables,
  MAX_ROWS,
  runQuery,
  type Table,
} from './engine.ts';

const SETUP = `
CREATE TABLE nodalas (id INTEGER PRIMARY KEY, nosaukums TEXT);
CREATE TABLE darbinieki (id INTEGER PRIMARY KEY, vards TEXT, nodala INTEGER, alga REAL);
INSERT INTO nodalas VALUES (1, 'Mehatronika'), (2, 'IT');
INSERT INTO darbinieki VALUES (1, 'Anna', 1, 1500), (2, 'Jānis', 2, 1800), (3, 'Līga', 2, NULL);
`;

let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs();
});

const table = (query: string): Table | null => {
  const result = runQuery(SQL, SETUP, query);
  return result.ok ? result.table : expect.fail(result.error);
};

describe('runQuery', () => {
  it('returns the columns and rows of the last statement', () => {
    expect(table('SELECT vards, alga FROM darbinieki WHERE nodala = 2 ORDER BY id')).toEqual({
      columns: ['vards', 'alga'],
      rows: [
        ['Jānis', 1800],
        ['Līga', null],
      ],
      cut: false,
    });
  });

  it('joins tables and groups', () => {
    const result = table(
      'SELECT n.nosaukums, count(*) FROM darbinieki d JOIN nodalas n ON n.id = d.nodala GROUP BY n.id ORDER BY n.id',
    );
    expect(result?.rows).toEqual([
      ['Mehatronika', 1],
      ['IT', 2],
    ]);
  });

  it('tells the error of SQLite', () => {
    expect(runQuery(SQL, SETUP, 'SELECT * FROM klienti')).toEqual({
      ok: false,
      error: 'no such table: klienti',
    });
  });

  it('counts changed rows and starts every query from the prepared data', () => {
    expect(runQuery(SQL, SETUP, 'UPDATE darbinieki SET alga = 2000 WHERE nodala = 2')).toEqual({
      ok: true,
      table: null,
      changes: 2,
    });
    expect(runQuery(SQL, SETUP, 'DELETE FROM darbinieki')).toMatchObject({ changes: 3 });
    expect(table('SELECT count(*) FROM darbinieki')?.rows).toEqual([[3]]);
  });

  it('cuts long results', () => {
    const many = table(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${MAX_ROWS + 50}) SELECT i FROM n`,
    );
    expect(many?.rows).toHaveLength(MAX_ROWS);
    expect(many?.cut).toBe(true);
  });
});

describe('the prepared database', () => {
  it('lists its tables with columns and the number of rows', () => {
    expect(describeTables(SQL, SETUP)).toEqual([
      { name: 'nodalas', columns: ['id', 'nosaukums'], rows: 2 },
      { name: 'darbinieki', columns: ['id', 'vards', 'nodala', 'alga'], rows: 3 },
    ]);
  });

  it('reports a mistake in it', () => {
    expect(checkSetup(SQL, SETUP)).toBeNull();
    expect(checkSetup(SQL, 'CREATE TABLE x (a); INSERT INTO y VALUES (1);')).toBe(
      'no such table: y',
    );
  });
});

describe('compareResults', () => {
  const solution = 'SELECT vards FROM darbinieki WHERE nodala = 2';
  it('ignores column names and, without ORDER BY, the order of rows', () => {
    const expected = table(solution);
    const actual = table(
      'SELECT vards AS v FROM darbinieki WHERE alga > 1600 OR alga IS NULL ORDER BY id DESC',
    );
    expect(compareResults(actual, expected, solution)).toEqual({ same: true });
  });

  it('keeps the order when the solution sorts', () => {
    const sorted = `${solution} ORDER BY vards`;
    const reversed = table(`${solution} ORDER BY vards DESC`);
    expect(compareResults(reversed, table(sorted), sorted)).toEqual({
      same: false,
      reason: 'values',
    });
  });

  it('says what differs', () => {
    const expected = table(solution);
    expect(
      compareResults(
        table('SELECT vards, alga FROM darbinieki WHERE nodala = 2'),
        expected,
        solution,
      ),
    ).toEqual({
      same: false,
      reason: 'columns',
    });
    expect(compareResults(table('SELECT vards FROM darbinieki'), expected, solution)).toEqual({
      same: false,
      reason: 'rows',
    });
  });
});
