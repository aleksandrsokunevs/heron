import type { BlockOf } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import type { SqlJsStatic, SqlValue } from 'sql.js';
import { t } from '../messages.ts';
import {
  checkSetup,
  compareResults,
  describeTables,
  loadSqlite,
  MAX_ROWS,
  runQuery,
  type QueryResult,
  type TableInfo,
  type Verdict,
} from './engine.ts';

/** English messages of SQLite that learners meet most often, with a Latvian hint. */
const HINTS: readonly [RegExp, Parameters<typeof t>[0]][] = [
  [/^no such table/, 'sql.hint.table'],
  [/^no such column/, 'sql.hint.column'],
  [/syntax error|incomplete input/, 'sql.hint.syntax'],
];

/**
 * A query in a prepared database. The database is made anew from `setup` for every query.
 */
export class HeronSql extends LitElement {
  static override properties = {
    block: { attribute: false },
    task: { attribute: false },
    query: { state: true },
    result: { state: true },
    verdict: { state: true },
    tables: { state: true },
    failed: { state: true },
    setupError: { state: true },
  };

  declare block: BlockOf<'sql'>;
  /** The rendered Markdown of the task. */
  declare task: unknown;
  declare private query: string;
  declare private result: QueryResult | null;
  declare private verdict: Verdict | null;
  declare private tables: TableInfo[] | null;
  declare private failed: boolean;
  /** A mistake in the prepared database: for the author, who sees it in the preview. */
  declare private setupError: string | null;
  private sql: SqlJsStatic | null = null;
  private shownBlock: BlockOf<'sql'> | null = null;

  constructor() {
    super();
    this.query = '';
    this.result = null;
    this.verdict = null;
    this.tables = null;
    this.failed = false;
    this.setupError = null;
  }

  protected override createRenderRoot() {
    return this;
  }

  protected override willUpdate(): void {
    // The editor sends a new block with every change; what the learner typed stays meanwhile.
    if (this.block === this.shownBlock) return;
    const before = this.shownBlock;
    this.shownBlock = this.block;
    if (!before || before.query !== this.block.query) this.query = this.block.query ?? '';
    if (!before || before.setup !== this.block.setup || before.solution !== this.block.solution) {
      this.result = null;
      this.verdict = null;
      this.tables = null;
      void this.prepare();
    }
  }

  private async prepare(): Promise<void> {
    try {
      this.sql ??= await loadSqlite();
      this.setupError = checkSetup(this.sql, this.block.setup);
      this.tables = describeTables(this.sql, this.block.setup);
      this.failed = false;
    } catch {
      this.failed = true;
    }
  }

  private run(event?: Event): void {
    event?.preventDefault();
    if (!this.sql) return;
    const { setup, solution } = this.block;
    this.result = runQuery(this.sql, setup, this.query);
    if (!solution || !this.result.ok) {
      this.verdict = null;
      return;
    }
    const expected = runQuery(this.sql, setup, solution);
    this.verdict = expected.ok ? compareResults(this.result.table, expected.table, solution) : null;
  }

  private reset(): void {
    this.query = this.block.query ?? '';
    this.result = null;
    this.verdict = null;
  }

  private keydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) this.run(event);
  }

  protected override render() {
    const id = `sql-${this.block.id}`;
    return html`<form class="exercise sql" @submit=${(e: Event) => this.run(e)}>
      <div class="task"><span class="label">${t('sql.label')}</span>${this.task}</div>
      ${this.renderTables()}
      <label class="query" for=${id}>${t('sql.query')}</label>
      <textarea
        id=${id}
        rows="4"
        spellcheck="false"
        autocapitalize="off"
        .value=${this.query}
        @input=${(e: Event) => (this.query = (e.target as HTMLTextAreaElement).value)}
        @keydown=${(e: KeyboardEvent) => this.keydown(e)}
      ></textarea>
      <div class="buttons">
        <button
          type="submit"
          class="primary"
          ?disabled=${!this.sql || this.query.trim() === ''}
          aria-describedby=${this.sql ? nothing : `${id}-loading`}
        >
          ${t('sql.run')}
        </button>
        <button type="button" @click=${() => this.reset()}>${t('sql.reset')}</button>
        <small>${t('sql.keys')}</small>
      </div>
      ${
        this.sql || this.failed
          ? nothing
          : html`<p class="loading" id=${`${id}-loading`}>${t('sql.loading')}</p>`
      }
      ${this.failed ? html`<p class="error" role="alert">${t('sql.unavailable')}</p>` : nothing}
      ${
        this.setupError
          ? html`<p class="error" role="alert">
              <strong>${t('sql.setupError')}</strong> <code>${this.setupError}</code>
            </p>`
          : nothing
      }
      <div class="outcome" aria-live="polite">${this.renderResult()} ${this.renderVerdict()}</div>
    </form>`;
  }

  private renderTables() {
    if (!this.tables || this.tables.length === 0) return nothing;
    return html`<ul class="tables" aria-label=${t('sql.tables')}>
      ${this.tables.map(
        ({ name, columns, rows }) =>
          html`<li>
            <code>${name}</code> (${columns.join(', ')})
            <span class="rows">${t('sql.rows', { count: rows })}</span>
          </li>`,
      )}
    </ul>`;
  }

  private renderResult() {
    const { result } = this;
    if (!result) return nothing;
    if (!result.ok) {
      const hint = HINTS.find(([pattern]) => pattern.test(result.error))?.[1];
      return html`<p class="error">
        <strong>${t('sql.error')}</strong> <code>${result.error}</code>
        ${hint ? html`<br />${t(hint)}` : nothing}
      </p>`;
    }
    const { table, changes } = result;
    if (!table) return html`<p class="note">${t('sql.changes', { count: changes })}</p>`;
    const cell = (value: SqlValue) =>
      value === null
        ? html`<td class="null">NULL</td>`
        : html`<td class=${typeof value === 'number' ? 'number' : ''}>
            ${value instanceof Uint8Array ? `[${value.length} B]` : String(value)}
          </td>`;
    return html`<div class="result">
      <table>
        <thead>
          <tr>
            ${table.columns.map((c) => html`<th scope="col">${c}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${table.rows.map(
            (row) =>
              html`<tr>
                ${row.map(cell)}
              </tr>`,
          )}
        </tbody>
      </table>
      <p class="note">
        ${
          table.cut
            ? t('sql.cut', { count: MAX_ROWS })
            : t('sql.rows', { count: table.rows.length })
        }
      </p>
    </div>`;
  }

  private renderVerdict() {
    const { verdict } = this;
    if (!verdict) return nothing;
    if (verdict.same) return html`<p class="verdict right">${t('sql.right')}</p>`;
    return html`<p class="verdict wrong">${t(`sql.wrong.${verdict.reason}`)}</p>`;
  }
}

if (!customElements.get('heron-sql')) customElements.define('heron-sql', HeronSql);

declare global {
  interface HTMLElementTagNameMap {
    'heron-sql': HeronSql;
  }
}
