import '@heron/models/pid/element';
import type { PidView, PidViewEvent } from '@heron/models/pid/element';
import type { Block, BlockOf } from '@heron/schema';
import katex from 'katex';
import { html, nothing } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { Assets } from './embed.ts';
import { renderMarkdown } from './markdown.ts';

const NOTHING_LOCKED: never[] = [];
const FULL_RANGES = {};

type ModelOptions = {
  view?: PidView | null;
  unlocked?: boolean;
  onChange?: (event: PidViewEvent) => void;
  /** Content shown beside the chart, next to the sliders. */
  aside?: unknown;
};

/** Renders the blocks that look the same in every player. */
export class ContentRenderer {
  private readonly assets: Assets;
  private readonly cache = new Map<string, unknown>();

  constructor(assets: Assets) {
    this.assets = assets;
  }

  render(block: Block) {
    switch (block.type) {
      case 'text':
        return html`<div class="text">${this.markdown(block)}</div>`;
      case 'formula':
        return html`<div class="formula">
          ${this.once(block.id, () =>
            katex.renderToString(block.latex, { displayMode: true, throwOnError: false }),
          )}
        </div>`;
      case 'model':
        return this.model(block);
      default:
        return nothing;
    }
  }

  markdown(block: { id: string; markdown: string }): unknown {
    return this.once(block.id, () => renderMarkdown(block.markdown, this.assets));
  }

  model(block: BlockOf<'model'>, options: ModelOptions = {}) {
    const { view = null, unlocked = false, onChange, aside } = options;
    return html`<heron-pid-step
      .config=${block.config}
      .locked=${unlocked ? NOTHING_LOCKED : (block.locked ?? NOTHING_LOCKED)}
      .ranges=${block.ranges ?? FULL_RANGES}
      .view=${view}
      @heron-model-change=${onChange}
      >${aside ? html`<div slot="aside" class="aside">${aside}</div>` : nothing}</heron-pid-step
    >`;
  }

  /** Content never changes after loading, so each block is rendered once. */
  private once(id: string, render: () => string): unknown {
    let result = this.cache.get(id);
    if (result === undefined) {
      result = unsafeHTML(render());
      this.cache.set(id, result);
    }
    return result;
  }
}
