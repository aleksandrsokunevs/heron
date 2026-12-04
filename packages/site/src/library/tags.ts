import { html, LitElement } from 'lit';
import { live } from 'lit/directives/live.js';
import { t } from '../messages.ts';

export type TagsEvent = CustomEvent<string[]>;

let count = 0;

/** Tags as removable labels with a field for the next one; emits `heron-tags`. */
export class HeronTags extends LitElement {
  static override properties = {
    value: { attribute: false },
    known: { attribute: false },
    text: { state: true },
  };

  declare value: readonly string[];
  /** Offered while typing. */
  declare known: readonly string[];
  declare private text: string;

  private readonly listId = `tags-${++count}`;

  constructor() {
    super();
    this.value = [];
    this.known = [];
    this.text = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  private send(tags: string[]): void {
    this.dispatchEvent(new CustomEvent('heron-tags', { detail: tags, bubbles: true }));
  }

  private add(): void {
    // The same tag with other capitals would only split the list.
    const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
    const added = this.text
      .split(',')
      .map((tag) => tag.trim().slice(0, 60))
      .map((tag) => this.known.find(same(tag)) ?? tag)
      .filter((tag) => tag && !this.value.some(same(tag)));
    this.text = '';
    if (added.length > 0) this.send([...new Set([...this.value, ...added])]);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.add();
    } else if (event.key === 'Backspace' && this.text === '' && this.value.length > 0) {
      this.send(this.value.slice(0, -1));
    }
  }

  protected override render() {
    return html`<div class="tags">
      ${this.value.map(
        (tag) =>
          html`<span class="tag"
            >${tag}<button
              type="button"
              aria-label=${t('source.removeTag', { tag })}
              @click=${() => this.send(this.value.filter((other) => other !== tag))}
            >
              ✕
            </button></span
          >`,
      )}
      <input
        type="text"
        list=${this.listId}
        aria-label=${t('source.newTag')}
        .value=${live(this.text)}
        @input=${(e: Event) => (this.text = (e.target as HTMLInputElement).value)}
        @keydown=${this.onKeyDown}
        @change=${() => this.add()}
      />
      <datalist id=${this.listId}>
        ${this.known
          .filter((tag) => !this.value.includes(tag))
          .map((tag) => html`<option value=${tag}></option>`)}
      </datalist>
    </div>`;
  }
}

customElements.define('heron-tags', HeronTags);
