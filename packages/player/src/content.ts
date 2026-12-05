import { MODEL_IDS, settingsOf } from '@heron/models';
import '@heron/models/elements';
import type { ModelView, ModelViewEvent } from '@heron/models/elements';
import type { Block, BlockOf } from '@heron/schema';
import katex from 'katex';
import { html, nothing } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { Assets } from './embed.ts';
import { renderMarkdown } from './markdown.ts';
import './code/element.ts';
import './sql/element.ts';

const NOTHING_LOCKED: never[] = [];
const FULL_RANGES = {};

const TAGS = Object.fromEntries(MODEL_IDS.map((id) => [id, unsafeStatic(`heron-${id}`)]));

type ModelOptions = {
  view?: ModelView | null;
  unlocked?: boolean;
  onChange?: (event: ModelViewEvent) => void;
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
      case 'image':
        return this.image(block);
      case 'model':
        return this.model(block);
      case 'sql':
        return html`<heron-sql
          .block=${block}
          .task=${html`${this.markdown({ id: block.id, markdown: block.task })}`}
        ></heron-sql>`;
      case 'code':
        return html`<heron-code
          .block=${block}
          .task=${html`${this.markdown({ id: block.id, markdown: block.task })}`}
        ></heron-code>`;
      default:
        return nothing;
    }
  }

  /** Address or data of an image that the lesson names. */
  source(src: string): string {
    return this.assets[src] ?? src;
  }

  /** A drawing can be enlarged without loss, a photo cannot. */
  isDrawing(src: string): boolean {
    return /^data:image\/svg|\.svg$/.test(this.source(src));
  }

  private image({ src, alt, caption, credit }: BlockOf<'image'>) {
    return html`<figure class="image ${this.isDrawing(src) ? 'drawing' : ''}">
      <img src=${this.source(src)} alt=${alt} />
      ${
        caption || credit
          ? html`<figcaption>
              ${caption} ${credit ? html`<small>${credit}</small>` : nothing}
            </figcaption>`
          : nothing
      }
    </figure>`;
  }

  markdown(block: { id: string; markdown: string }): unknown {
    return this.once(block.id, () => renderMarkdown(block.markdown, this.assets));
  }

  model(block: BlockOf<'model'>, options: ModelOptions = {}) {
    const { view = null, unlocked = false, onChange, aside } = options;
    const { config, locked = NOTHING_LOCKED, ranges = FULL_RANGES } = settingsOf(block);
    const tag = TAGS[block.model];
    return staticHtml`<${tag}
      class="model"
      .config=${config}
      .locked=${unlocked ? NOTHING_LOCKED : locked}
      .ranges=${ranges}
      .image=${block.model === 'find-error' ? this.source(block.config.src) : ''}
      .view=${view}
      @heron-model-change=${onChange}
      >${aside ? html`<div slot="aside" class="aside">${aside}</div>` : nothing}</${tag}>`;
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
