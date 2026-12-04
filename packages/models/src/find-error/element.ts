import { html, nothing, type PropertyDeclarations } from 'lit';
import { ModelElement } from '../element.ts';
import { createTranslator } from '../i18n.ts';
import { spotAt, type Point } from './check.ts';
import { findError, type FindErrorConfig } from './definition.ts';

const t = createTranslator({
  question: 'Kur shēmā ir kļūda? Klikšķini uz tās vietas.',
  area: 'Shēma: {alt} Ar bultiņām pārvieto krustiņu, ar Enter norādi kļūdu.',
  found: 'Atrasts: {found} no {total}',
  misses: 'Nepareizi mēģinājumi: {count}',
  miss: 'Šeit kļūdas nav. Mēģini vēlreiz!',
  hit: 'Pareizi!',
  all: 'Pareizi, visas kļūdas atrastas!',
  show: 'Rādīt atbildi',
  noImage: 'Shēma vēl nav izvēlēta.',
});

/** A click and the mistake that it found, or -1. */
type Click = Point & { spot: number };
type State = { clicks: readonly Click[]; shown: boolean };

const STEP = 2;

export class HeronFindError extends ModelElement<State> {
  static override properties: PropertyDeclarations = {
    image: { attribute: false },
    aspect: { state: true },
    cursor: { state: true },
  };

  protected readonly definition = findError;
  protected override readonly comparable = false;
  /** Address of the drawing, if it is not the one in the lesson. */
  declare image: string;
  /** Height over width. */
  declare private aspect: number;
  /** Place of the cross that the keyboard moves. */
  declare private cursor: Point;

  constructor() {
    super();
    this.image = '';
    this.aspect = 0.6;
    this.cursor = { x: 50, y: 50 };
  }

  protected override reset(): void {
    super.reset();
    this.cursor = { x: 50, y: 50 };
  }

  private get input(): FindErrorConfig {
    return this.config as FindErrorConfig;
  }

  protected override initialState(): State {
    return { clicks: [], shown: false };
  }

  protected calculate(): void {}

  private get found(): Set<number> {
    return new Set(this.state.clicks.map((c) => c.spot).filter((spot) => spot >= 0));
  }

  private get finished(): boolean {
    return this.state.shown || this.found.size === (this.input.spots ?? []).length;
  }

  private mark(point: Point): void {
    if (this.finished) return;
    const spot = spotAt(this.input.spots, point, this.aspect);
    this.change({
      state: { ...this.state, clicks: [...this.state.clicks, { ...point, spot }] },
    });
  }

  private readonly onClick = (event: MouseEvent): void => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const point = {
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100,
    };
    this.cursor = point;
    this.mark(point);
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (!move && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    // Otherwise the arrows would also turn the slide.
    event.stopPropagation();
    if (!move) return this.mark(this.cursor);
    const step = event.shiftKey ? STEP / 4 : STEP;
    const within = (value: number) => Math.min(100, Math.max(0, value));
    this.cursor = {
      x: within(this.cursor.x + move[0] * step),
      y: within(this.cursor.y + (move[1] * step) / this.aspect),
    };
  };

  private feedback(): string {
    const last = this.state.clicks.at(-1);
    if (!last || this.state.shown) return '';
    if (last.spot < 0) return t('miss');
    return t(this.finished && this.input.spots.length > 1 ? 'all' : 'hit');
  }

  protected override renderActions() {
    return html`<button
      type="button"
      data-action="show"
      ?disabled=${this.finished}
      @click=${() => this.change({ state: { ...this.state, shown: true } })}
    >
      ${t('show')}
    </button>`;
  }

  protected override renderExtra() {
    const { spots = [] } = this.input;
    const { found } = this;
    const misses = this.state.clicks.filter((c) => c.spot < 0).length;
    const last = this.state.clicks.at(-1);
    const visible = spots.map((spot, i) => ({ ...spot, i })).filter(({ i }) => this.isOpen(i));
    return html`<p class="score">
        ${t('found', { found: found.size, total: spots.length })}
        ${misses > 0 ? html`<br />${t('misses', { count: misses })}` : nothing}
      </p>
      <div role="status">
        <p class="feedback ${last && last.spot < 0 ? 'wrong' : 'right'}">${this.feedback()}</p>
        ${
          visible.length > 0
            ? html`<ol class="explanations">
                ${visible.map(({ i, explanation }) => html`<li value=${i + 1}>${explanation}</li>`)}
              </ol>`
            : nothing
        }
      </div>`;
  }

  private isOpen(index: number): boolean {
    return this.state.shown || this.found.has(index);
  }

  protected renderView() {
    const { src, alt = '', question, spots = [] } = this.input;
    const address = this.image || src;
    const place = ({ x, y }: Point) => `left:${x}%;top:${y}%`;
    return html`<p class="question">${question || t('question')}</p>
      ${
        address
          ? html`<div class="chart">
              <div
                class="picture ${this.finished ? 'finished' : ''}"
                style="--aspect:${this.aspect}"
                tabindex="0"
                role="application"
                aria-label=${t('area', { alt: /[.!?]$/.test(alt) ? alt : `${alt}.` })}
                @click=${this.onClick}
                @keydown=${this.onKey}
              >
                <img
                  src=${address}
                  alt=""
                  draggable="false"
                  @load=${({ target }: Event) => {
                    const { naturalWidth, naturalHeight } = target as HTMLImageElement;
                    if (naturalWidth > 0) this.aspect = naturalHeight / naturalWidth;
                  }}
                />
                ${this.state.clicks
                  .filter((c) => c.spot < 0)
                  .map((c) => html`<span class="miss" style=${place(c)}>✕</span>`)}
                ${spots.map((spot, i) =>
                  this.isOpen(i)
                    ? html`<span class="spot" style="${place(spot)};width:${spot.radius * 2}%"
                        ><b>${i + 1}</b></span
                      >`
                    : nothing,
                )}
                <span class="cross" style=${place(this.cursor)}></span>
              </div>
            </div>`
          : html`<p class="remark">${t('noImage')}</p>`
      }`;
  }
}

if (!customElements.get('heron-find-error')) {
  customElements.define('heron-find-error', HeronFindError);
}

declare global {
  interface HTMLElementTagNameMap {
    'heron-find-error': HeronFindError;
  }
}
