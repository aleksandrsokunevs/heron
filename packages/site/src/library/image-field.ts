import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { t } from '../messages.ts';
import { fileAddress, listSources, problemOf, uploadFile, type Source } from './api.ts';
import { siteAddress, sourceAddress } from './images.ts';
import { creditOf, filterSources } from './search.ts';

export type ChosenImage = { src: string; title: string; credit: string };
export type ImageEvent = CustomEvent<ChosenImage>;

const ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.avif,.svg';

/** An image of the lesson with a window to choose it from the library; emits `heron-image`. */
export class HeronImageField extends LitElement {
  static override properties = {
    src: { attribute: false },
    images: { state: true },
    query: { state: true },
    message: { state: true },
  };

  declare src: string;
  declare private images: Source[] | null;
  declare private query: string;
  declare private message: string;

  constructor() {
    super();
    this.src = '';
    this.images = null;
    this.query = '';
    this.message = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override focus(): void {
    void this.updateComplete.then(() => this.querySelector('button')?.focus());
  }

  private get dialog(): HTMLDialogElement | null {
    return this.querySelector('dialog');
  }

  private async open(): Promise<void> {
    this.query = '';
    this.message = '';
    this.dialog?.showModal();
    try {
      this.images = (await listSources()).filter(({ kind }) => kind === 'image');
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
    }
  }

  private choose(source: Source): void {
    this.dialog?.close();
    const detail = {
      src: sourceAddress(source),
      title: source.title,
      credit: creditOf(source),
    };
    this.dispatchEvent(new CustomEvent('heron-image', { detail, bubbles: true }));
  }

  private async upload(file: File | undefined): Promise<void> {
    if (!file) return;
    this.message = t('library.uploading', { file: file.name });
    try {
      const { source } = await uploadFile(file, file.name);
      if (source.kind === 'image') this.choose(source);
      else this.message = t('picker.notImage', { file: file.name });
    } catch (error) {
      this.message = t('problem.file', {
        file: file.name,
        problem: t(`problem.${problemOf(error)}`),
      });
    }
  }

  private readonly onPaste = (event: ClipboardEvent): void => {
    const file = event.clipboardData?.files[0];
    if (!file) return;
    event.preventDefault();
    void this.upload(file);
  };

  private readonly onDrop = (event: DragEvent): void => {
    event.preventDefault();
    void this.upload(event.dataTransfer?.files[0]);
  };

  protected override render() {
    const { src, images } = this;
    const found = filterSources(images ?? [], { query: this.query, kind: '', tag: '' });
    return html`<div class="image-field">
        ${src ? html`<img src=${siteAddress(src)} alt="" />` : nothing}
        <button type="button" @click=${() => this.open()}>
          ${t(src ? 'picker.replace' : 'picker.choose')}
        </button>
      </div>
      <dialog
        class="dialog wide"
        aria-labelledby="picker-title"
        @paste=${this.onPaste}
        @dragover=${(e: Event) => e.preventDefault()}
        @drop=${this.onDrop}
      >
        <h2 id="picker-title">${t('picker.title')}</h2>
        <div class="tools">
          <input
            type="search"
            aria-label=${t('library.search')}
            placeholder=${t('library.searchHint')}
            .value=${live(this.query)}
            @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
          />
          <label class="button">
            ${t('picker.upload')}
            <input
              type="file"
              accept=${ACCEPT}
              @change=${(event: Event) => {
                const input = event.target as HTMLInputElement;
                const file = input.files?.[0];
                void this.upload(file);
                input.value = '';
              }}
            />
          </label>
        </div>
        <p role="status">
          ${this.message || (images && found.length === 0 ? t(images.length === 0 ? 'picker.none' : 'library.noneFound') : t('picker.hint'))}
        </p>
        <ul>
          ${found.map(
            (source) =>
              html`<li>
                <button type="button" @click=${() => this.choose(source)}>
                  <img src=${fileAddress(source.id)} alt="" loading="lazy" />
                  <span>${source.title}</span>
                </button>
              </li>`,
          )}
        </ul>
        <div class="buttons">
          <button type="button" @click=${() => this.dialog?.close()}>${t('picker.close')}</button>
        </div>
      </dialog>`;
  }
}

customElements.define('heron-image-field', HeronImageField);
