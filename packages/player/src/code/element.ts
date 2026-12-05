import type { BlockOf } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { t } from '../messages.ts';
import {
  compareOutput,
  MAX_LINES,
  runCode,
  TIME_LIMIT,
  type OutputVerdict,
  type RunResult,
} from './runner.ts';

/** Messages of JavaScript that learners meet most often, with a Latvian hint. */
const HINTS: readonly [RegExp, Parameters<typeof t>[0]][] = [
  [/^ReferenceError: .* is not defined/, 'code.hint.undefined'],
  [/^SyntaxError/, 'code.hint.syntax'],
  [/^TypeError: .* is not a function/, 'code.hint.function'],
  [
    /^TypeError: Cannot read properties of (undefined|null)|^TypeError: .* is (undefined|null)/,
    'code.hint.empty',
  ],
];

/** A short JavaScript program that runs in a worker of its own. */
export class HeronCode extends LitElement {
  static override properties = {
    block: { attribute: false },
    task: { attribute: false },
    code: { state: true },
    running: { state: true },
    result: { state: true },
    verdict: { state: true },
  };

  declare block: BlockOf<'code'>;
  /** The rendered Markdown of the task. */
  declare task: unknown;
  declare private code: string;
  declare private running: boolean;
  declare private result: RunResult | null;
  declare private verdict: OutputVerdict | null;
  private shownBlock: BlockOf<'code'> | null = null;

  constructor() {
    super();
    this.code = '';
    this.running = false;
    this.result = null;
    this.verdict = null;
  }

  protected override createRenderRoot() {
    return this;
  }

  protected override willUpdate(): void {
    // The editor sends a new block with every change; what the learner typed stays meanwhile.
    if (this.block === this.shownBlock) return;
    const before = this.shownBlock;
    this.shownBlock = this.block;
    if (!before || before.code !== this.block.code) this.code = this.block.code ?? '';
    if (!before || before.expected !== this.block.expected) this.verdict = null;
  }

  private async run(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.running) return;
    this.running = true;
    try {
      const result = await runCode(this.code);
      this.result = result;
      const { expected } = this.block;
      this.verdict =
        expected && !result.error && !result.timedOut
          ? compareOutput(result.output, expected)
          : null;
    } finally {
      this.running = false;
    }
  }

  private reset(): void {
    this.code = this.block.code ?? '';
    this.result = null;
    this.verdict = null;
  }

  private keydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void this.run(event);
  }

  protected override render() {
    const id = `code-${this.block.id}`;
    return html`<form class="exercise code" @submit=${(e: Event) => this.run(e)}>
      <div class="task"><span class="label">${t('code.label')}</span>${this.task}</div>
      <label class="query" for=${id}>${t('code.program')}</label>
      <textarea
        id=${id}
        rows="6"
        spellcheck="false"
        autocapitalize="off"
        .value=${this.code}
        @input=${(e: Event) => (this.code = (e.target as HTMLTextAreaElement).value)}
        @keydown=${(e: KeyboardEvent) => this.keydown(e)}
      ></textarea>
      <div class="buttons">
        <button type="submit" class="primary" ?disabled=${this.running || this.code.trim() === ''}>
          ${t('code.run')}
        </button>
        <button type="button" @click=${() => this.reset()}>${t('code.reset')}</button>
        <small>${t('code.keys')}</small>
      </div>
      <div class="outcome" aria-live="polite">
        ${this.running ? html`<p class="note">${t('code.running')}</p>` : nothing}
        ${this.renderResult()} ${this.renderVerdict()}
      </div>
    </form>`;
  }

  private renderResult() {
    const { result } = this;
    if (!result) return nothing;
    const { output, error, timedOut, cut } = result;
    const hint = error && HINTS.find(([pattern]) => pattern.test(error.message))?.[1];
    return html`<pre class="output" aria-label=${t('code.output')} data-empty=${t('code.noOutput')}>
${output.join('\n')}</pre>
      ${cut ? html`<p class="note">${t('code.cut', { count: MAX_LINES })}</p>` : nothing}
      ${
        error
          ? html`<p class="error">
              <strong
                >${error.line ? t('code.errorAt', { line: error.line }) : t('code.error')}</strong
              >
              <code>${error.message}</code>
              ${hint ? html`<br />${t(hint)}` : nothing}
            </p>`
          : nothing
      }
      ${
        timedOut
          ? html`<p class="error">${t('code.timeout', { seconds: TIME_LIMIT / 1000 })}</p>`
          : nothing
      }`;
  }

  private renderVerdict() {
    const { verdict } = this;
    if (!verdict) return nothing;
    if (verdict.same) return html`<p class="verdict right">${t('code.right')}</p>`;
    const { line, expected, actual } = verdict;
    const text =
      actual === null
        ? t('code.wrong.missing', { line })
        : expected === null
          ? t('code.wrong.extra', { line })
          : t('code.wrong.line', { line, expected, actual });
    return html`<p class="verdict wrong">${text}</p>`;
  }
}

if (!customElements.get('heron-code')) customElements.define('heron-code', HeronCode);

declare global {
  interface HTMLElementTagNameMap {
    'heron-code': HeronCode;
  }
}
