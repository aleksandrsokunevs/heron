import { MODELS, type ModelId } from '@heron/models';
import { html, LitElement, nothing } from 'lit';
import type { StoredModel } from '../api.ts';
import { BLOCK_TYPES, type BlockType } from '../edit.ts';
import { t } from '../messages.ts';

export type BlockChoice = { type: BlockType; model?: ModelId; file?: unknown };

/** Letters without their marks, so that "seciba" finds "Secība". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

type Item = { key: string; title: string; about: string; choice: BlockChoice; model?: string };

/**
 * The menu that adds a block where the "+" was pressed: the kinds of blocks, the models by area
 * and the teacher's own models, with a search. It sends `heron-pick` or `heron-close`.
 */
export class HeronBlockMenu extends LitElement {
  static override properties = {
    models: { attribute: false },
    own: { attribute: false },
    query: { state: true },
  };

  /** The built-in models that the teacher has chosen to see. */
  declare models: readonly ModelId[];
  declare own: readonly StoredModel[];
  declare private query: string;

  constructor() {
    super();
    this.models = [];
    this.own = [];
    this.query = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override firstUpdated(): void {
    this.querySelector('input')?.focus({ preventScroll: true });
    this.scrollIntoView({ block: 'nearest' });
  }

  private pick(choice: BlockChoice): void {
    this.dispatchEvent(new CustomEvent<BlockChoice>('heron-pick', { detail: choice }));
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent('heron-close'));
  }

  private get choices(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('input, .choices button, .choices a')];
  }

  private readonly keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    const inSearch = event.target instanceof HTMLInputElement;
    if (event.key === 'Enter' && inSearch) {
      event.preventDefault();
      // A name that matches comes before a description that does.
      const buttons = [...this.querySelectorAll<HTMLElement>('.choices button')];
      const wanted = plain(this.query.trim());
      const named = buttons.find((b) =>
        plain(b.querySelector('.name')?.textContent ?? '').includes(wanted),
      );
      (named ?? buttons[0])?.click();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const all = this.choices;
    const now = all.indexOf(document.activeElement as HTMLElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    all.at((now + step + all.length) % all.length)?.focus();
  };

  private groups(): { title: string; items: Item[] }[] {
    const blocks: Item[] = BLOCK_TYPES.filter((type) => type !== 'model').map((type) => ({
      key: type,
      title: t(`block.${type}`),
      about: t(`block.about.${type}`),
      choice: { type },
    }));
    const areas = [...new Set(this.models.map((id) => MODELS[id].area))];
    const models = areas.map((area) => ({
      title: t('menu.models', { area: t(`area.${area}`) }),
      items: this.models
        .filter((id) => MODELS[id].area === area)
        .map((id) => ({
          key: id,
          model: id,
          title: MODELS[id].title,
          about: t(`models.about.${id}`),
          choice: { type: 'model' as const, model: id },
        })),
    }));
    const own: Item[] = this.own.map((stored) => {
      const file = stored.file as { title?: string; summary?: string };
      return {
        key: stored.id,
        model: stored.id,
        title: file.title ?? '',
        about: file.summary ?? '',
        choice: { type: 'model', model: 'custom', file: stored.file },
      };
    });
    const wanted = plain(this.query.trim());
    const found = (item: Item) => !wanted || plain(`${item.title} ${item.about}`).includes(wanted);
    return [
      { title: t('menu.blocks'), items: blocks },
      ...models,
      { title: t('models.heading'), items: own },
    ].map((group) => ({ ...group, items: group.items.filter(found) }));
  }

  protected override render() {
    const groups = this.groups();
    const none = groups.every((group) => group.items.length === 0);
    return html`<div
      class="block-menu"
      role="dialog"
      aria-label=${t('menu.label')}
      @keydown=${this.keys}
    >
      <div class="menu-top">
        <input
          type="search"
          aria-label=${t('menu.search')}
          placeholder=${t('menu.search')}
          .value=${this.query}
          @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
        />
        <button
          type="button"
          class="icon"
          aria-label=${t('menu.close')}
          @click=${() => this.close()}
        >
          ✕
        </button>
      </div>
      <div class="choices">
        ${groups.map(({ title, items }) =>
          items.length === 0
            ? nothing
            : html`<section>
                <h4>${title}</h4>
                ${items.map(
                  (item) =>
                    html`<button
                      type="button"
                      data-add=${item.model ? nothing : item.key}
                      data-model=${item.model ?? nothing}
                      @click=${() => this.pick(item.choice)}
                    >
                      <span class="name">${item.title}</span>
                      ${item.about ? html`<small>${item.about}</small>` : nothing}
                    </button>`,
                )}
              </section>`,
        )}
        ${none ? html`<p class="none">${t('menu.none')}</p>` : nothing}
        <p class="manage">
          <a href="models.html" target="_blank">${t('menu.manage')}</a>
        </p>
      </div>
    </div>`;
  }
}

if (!customElements.get('heron-block-menu'))
  customElements.define('heron-block-menu', HeronBlockMenu);

declare global {
  interface HTMLElementTagNameMap {
    'heron-block-menu': HeronBlockMenu;
  }
}
