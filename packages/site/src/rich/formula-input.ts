import katex from 'katex';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { MathfieldElement } from 'mathlive';
import { t } from '../messages.ts';
import { FORMULA_PARTS } from './formula-parts.ts';
import { toKatex } from './latex.ts';

// The fonts are the ones of KaTeX, which the page has already; nothing else is loaded.
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;

const BUTTONS = FORMULA_PARTS.map((part) => ({
  ...part,
  picture: unsafeHTML(katex.renderToString(part.show)),
}));

export type FormulaChangeEvent = CustomEvent<string>;

/** Visual editor of one formula, with LaTeX for those who prefer to type it. */
export class HeronFormula extends LitElement {
  static override properties = {
    latex: { attribute: false },
    label: { attribute: false },
    source: { state: true },
  };

  declare latex: string;
  declare label: string;
  declare private source: boolean;

  private field: MathfieldElement | undefined;
  /** What the field shows, in the form in which it was given or sent. */
  private shown: string | undefined;
  /** The last value of the field itself, which writes the same formula in its own way. */
  private reported = '';

  constructor() {
    super();
    this.latex = '';
    this.label = '';
    this.source = false;
  }

  protected override createRenderRoot() {
    return this;
  }

  override focus(): void {
    void this.updateComplete.then(() =>
      this.querySelector<HTMLElement>(this.source ? 'textarea' : 'math-field')?.focus(),
    );
  }

  private send(latex: string): void {
    this.shown = latex;
    this.latex = latex;
    this.dispatchEvent(new CustomEvent<string>('heron-formula', { detail: latex }));
  }

  /** The field reports changes a moment later; this takes over what was typed just now. */
  flush(): void {
    if (this.source || !this.field) return;
    const typed = this.field.getValue('latex');
    if (typed === this.reported) return;
    this.reported = typed;
    this.send(toKatex(typed));
  }

  private createField(): MathfieldElement {
    const field = new MathfieldElement();
    field.mathVirtualKeyboardPolicy = 'manual';
    field.setAttribute('aria-label', this.label);
    field.addEventListener('mount', () => {
      field.menuItems = [];
    });
    field.addEventListener('input', () => this.flush());
    return field;
  }

  protected override updated(_changed: PropertyValues): void {
    const place = this.querySelector('.field-place');
    if (!place) return;
    this.field ??= this.createField();
    if (this.field.parentElement !== place) place.append(this.field);
    if (this.latex === this.shown) return;
    this.shown = this.latex;
    this.field.setValue(this.latex, { silenceNotifications: true });
    this.reported = this.field.getValue('latex');
    // Something that only KaTeX knows; the visual editor would lose it with the first change.
    if (this.field.errors.length > 0) this.source = true;
  }

  private insert(latex: string): void {
    this.field?.insert(latex, { focus: true, selectionMode: 'placeholder' });
  }

  protected override render() {
    return html`<div class="formula-input">
      <div class="toolbar" role="toolbar" aria-label=${t('formula.parts')}>
        ${
          this.source
            ? nothing
            : BUTTONS.map(
                ({ name, insert, picture }) =>
                  html`<button
                    type="button"
                    aria-label=${name}
                    title=${name}
                    @mousedown=${(e: Event) => e.preventDefault()}
                    @click=${() => this.insert(insert)}
                  >
                    ${picture}
                  </button>`,
              )
        }
        <button
          type="button"
          class="source"
          aria-pressed=${String(this.source)}
          title=${t('formula.sourceHint')}
          @click=${() => {
            this.source = !this.source;
            this.shown = undefined;
            this.focus();
          }}
        >
          LaTeX
        </button>
      </div>
      ${
        this.source
          ? html`<textarea
              rows="2"
              class="code"
              aria-label=${this.label}
              .value=${live(this.latex)}
              @input=${(e: Event) => this.send((e.target as HTMLTextAreaElement).value)}
            ></textarea>`
          : html`<div class="field-place"></div>`
      }
    </div>`;
  }
}

customElements.define('heron-formula', HeronFormula);

declare global {
  interface HTMLElementTagNameMap {
    'heron-formula': HeronFormula;
  }
}
