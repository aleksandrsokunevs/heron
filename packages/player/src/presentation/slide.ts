import type { ModelViewEvent } from '@heron/models/elements';
import type { Block, Brand, Lesson, Page } from '@heron/schema';
import { html, LitElement, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { renderLogo } from '../brand.ts';
import type { ContentRenderer } from '../content.ts';
import { renderRights } from '../rights.ts';
import { arrange, imageLimit } from './arrange.ts';
import type { Deck, DeckState } from './deck.ts';
import { renderClassQuiz } from './quiz.ts';
import { renderTitleSlide } from './title-slide.ts';

/** Slides are laid out at this size and scaled as a whole, so they look the same everywhere. */
export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;

const ENLARGED = 1.2;

/** One page of the lesson as a 16:9 slide that fills the width of this element. */
export class HeronSlide extends LitElement {
  static override properties = {
    page: { attribute: false },
    lesson: { attribute: false },
    brand: { attribute: false },
    content: { attribute: false },
    deck: { attribute: false },
    state: { attribute: false },
  };

  /** Null for the opening slide. */
  declare page: Page | null;
  declare lesson: Lesson;
  declare brand: Brand | null;
  declare content: ContentRenderer;
  declare deck: Deck;
  /** Passed separately from the deck, so that a change of the state renders the slide again. */
  declare state: DeckState;

  private resize: ResizeObserver | undefined;

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this.resize = new ResizeObserver(() => {
      if (this.clientWidth > 0) {
        this.style.setProperty('--scale', String(this.clientWidth / SLIDE_WIDTH));
      }
      this.shrinkToFit();
    });
    this.resize.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resize?.disconnect();
  }

  private get blocks(): HTMLElement | null {
    return this.querySelector('.blocks');
  }

  protected override updated(changed: PropertyValues): void {
    const redrawn = changed.has('page') || changed.has('brand') || changed.has('lesson');
    if (!this.blocks || !redrawn) return;
    this.fit();
    for (const block of this.blocks.children) this.resize?.observe(block);
    // Formula fonts change the height of the content once they are loaded.
    void document.fonts?.ready.then(() => this.fit());
  }

  private fit(): void {
    const { blocks } = this;
    if (!blocks) return;
    // Text and questions are enlarged if there is room. Models already use the whole slide.
    const plain = this.page?.blocks.every((block) => block.type !== 'model') ?? false;
    blocks.style.zoom = String(plain ? ENLARGED : 1);
    this.shrinkToFit();
  }

  /** The exporter warns about slides that need this, but the class must still see everything. */
  private shrinkToFit(): void {
    const { blocks } = this;
    const body = blocks?.parentElement;
    if (!blocks || !body) return;
    // Bounding boxes, because offset sizes of a zoomed element are in its own zoomed pixels.
    const overflows = () =>
      blocks.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 0.5;
    let zoom = Number(blocks.style.zoom) || 1;
    while (overflows() && zoom > 0.4) {
      zoom -= 0.04;
      blocks.style.zoom = String(zoom);
    }
  }

  /** Content height at normal size minus the height of the slide, px; positive means too much. */
  overflow(): number {
    const { blocks } = this;
    const body = blocks?.parentElement;
    if (!blocks || !body) return 0;
    const { zoom } = blocks.style;
    blocks.style.zoom = '1';
    const scale = body.getBoundingClientRect().height / body.offsetHeight || 1;
    const bottom = (element: Element) => element.getBoundingClientRect().bottom;
    const result = (bottom(blocks) - bottom(body)) / scale;
    blocks.style.zoom = zoom;
    return result;
  }

  protected override render() {
    const { page, lesson, brand } = this;
    if (!page) return renderTitleSlide(lesson, brand, this.content);
    const { columns, aside } = arrange(page);
    const column = (blocks: Block[]) =>
      repeat(
        blocks,
        (block) => block.id,
        (block) => this.renderBlock(block, aside),
      );
    const limit = (blocks: Block[]) => `--image-height:${imageLimit(blocks)}px`;
    return html`<div class="slide">
      <div class="body">
        <h2>${page.title}</h2>
        ${
          columns.length === 1
            ? html`<div class="blocks" style=${limit(columns.flat())}>
                ${column(columns.flat())}
              </div>`
            : html`<div class="blocks halves">
                ${columns.map((blocks) => html`<div style=${limit(blocks)}>${column(blocks)}</div>`)}
              </div>`
        }
      </div>
      ${renderLogo(brand)}
      <div class="rights">${renderRights(lesson.meta)}</div>
    </div>`;
  }

  private renderBlock(block: Block, aside: Block[]) {
    const { deck, state } = this;
    if (block.type === 'quiz') {
      const revealed = state.revealed.includes(block.id);
      return renderClassQuiz(block, revealed, () =>
        deck.update({
          revealed: revealed
            ? state.revealed.filter((id) => id !== block.id)
            : [...state.revealed, block.id],
        }),
      );
    }
    if (block.type === 'model') {
      return this.content.model(block, {
        view: state.models[block.id] ?? null,
        unlocked: state.unlocked,
        onChange: ({ detail }: ModelViewEvent) =>
          deck.update({ models: { ...deck.state.models, [block.id]: detail } }),
        ...(aside.length > 0 && { aside: aside.map((b) => this.content.render(b)) }),
      });
    }
    return this.content.render(block);
  }
}

customElements.define('heron-slide', HeronSlide);

declare global {
  interface HTMLElementTagNameMap {
    'heron-slide': HeronSlide;
  }
}
