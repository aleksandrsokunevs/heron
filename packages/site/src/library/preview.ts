import { renderMarkdown } from '@heron/player/markdown';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { t } from '../messages.ts';
import { fileAddress, loadFile, type Source } from './api.ts';
import { decodeText } from './bytes.ts';
import type { Book } from './formats/epub.ts';
import type { PresentationSlide } from './formats/powerpoint.ts';
import { parseCsv, readExcel, type Sheet } from './formats/table.ts';

type Content =
  | { type: 'loading' | 'failed' | 'none' }
  | { type: 'document'; element: HTMLElement }
  | { type: 'text'; text: string }
  | { type: 'markdown'; html: string }
  | { type: 'sheets'; sheets: Sheet[] }
  | { type: 'book'; book: Book }
  | { type: 'slides'; slides: PresentationSlide[] };

/** More rows make the page slow and nobody reads them here. */
const MAX_ROWS = 500;

async function read(source: Source): Promise<Content> {
  // The browser itself shows these.
  if (['pdf', 'image', 'link'].includes(source.kind)) return { type: 'none' };
  const file = await loadFile(source.id);
  const bytes = async () => new Uint8Array(await file.arrayBuffer());
  switch (source.kind) {
    case 'word': {
      const { renderWord } = await import('./formats/word.ts');
      const element = document.createElement('div');
      await renderWord(file, element);
      return { type: 'document', element };
    }
    case 'excel':
      return { type: 'sheets', sheets: await readExcel(file) };
    case 'table':
      return { type: 'sheets', sheets: [{ name: '', rows: parseCsv(decodeText(await bytes())) }] };
    case 'epub':
      return { type: 'book', book: (await import('./formats/epub.ts')).openEpub(await bytes()) };
    case 'powerpoint': {
      const { readPowerPoint } = await import('./formats/powerpoint.ts');
      return { type: 'slides', slides: readPowerPoint(await bytes()) };
    }
    default: {
      const text = decodeText(await bytes());
      return source.file?.mediaType === 'text/markdown'
        ? { type: 'markdown', html: renderMarkdown(text) }
        : { type: 'text', text };
    }
  }
}

/** Shows what is inside a source, without any other program. */
export class HeronSourcePreview extends LitElement {
  static override properties = {
    source: { attribute: false },
    content: { state: true },
    open: { state: true },
  };

  declare source: Source;
  declare private content: Content;
  /** Open chapter of a book or sheet of a workbook. */
  declare private open: number;

  constructor() {
    super();
    this.content = { type: 'loading' };
    this.open = 0;
  }

  protected override createRenderRoot() {
    return this;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('source') || changed.get('source')?.id === this.source.id) return;
    this.open = 0;
    this.content = { type: 'loading' };
    void this.load(this.source);
  }

  private async load(source: Source): Promise<void> {
    let content: Content;
    try {
      content = await read(source);
    } catch {
      content = { type: 'failed' };
    }
    if (source.id === this.source.id) this.content = content;
  }

  protected override render() {
    const { source } = this;
    return html`<section
      class="show ${source.kind}"
      aria-label=${t('show.label', { title: source.title })}
    >
      ${this.renderContent(source)}
    </section>`;
  }

  private renderContent(source: Source) {
    const { content } = this;
    if (source.kind === 'pdf') {
      return html`<iframe title=${source.title} src=${fileAddress(source.id)}></iframe>`;
    }
    if (source.kind === 'image') {
      return html`<img src=${fileAddress(source.id)} alt=${source.title} />`;
    }
    if (source.kind === 'link') {
      return html`<div class="notice">
        <p>
          <a class="button" href=${source.url} target="_blank" rel="noopener noreferrer"
            >${t('show.openLink')}</a
          >
        </p>
        <p>${source.url}</p>
        <p>${t('show.link')}</p>
      </div>`;
    }
    switch (content.type) {
      case 'document':
        return content.element;
      case 'text':
        return html`<pre tabindex="0">${content.text}</pre>`;
      case 'markdown':
        return html`<div class="page text">${unsafeHTML(content.html)}</div>`;
      case 'sheets':
        return this.renderSheets(content.sheets);
      case 'book':
        return this.renderBook(content.book);
      case 'slides':
        return html`<p class="note">${t('show.powerpoint')}</p>
          ${content.slides.map(
            ({ texts, images }, index) =>
              html`<article class="page">
                <h3>${t('show.slide', { number: index + 1 })}</h3>
                ${texts.map((text) => html`<p>${text}</p>`)}
                ${images.map((image) => html`<img src=${image} alt="" />`)}
              </article>`,
          )}`;
      default:
        return html`<p class="notice" role="status">
          ${t(content.type === 'failed' ? 'show.failed' : 'show.loading')}
        </p>`;
    }
  }

  private renderSheets(sheets: Sheet[]) {
    const rows = sheets[this.open]?.rows ?? [];
    const columns = Math.max(0, ...rows.slice(0, MAX_ROWS).map((row) => row.length));
    return html`${
        sheets.length > 1
          ? html`<div class="parts" role="group" aria-label=${t('show.sheet')}>
              ${sheets.map(
                ({ name }, index) =>
                  html`<button
                    type="button"
                    aria-pressed=${index === this.open}
                    @click=${() => (this.open = index)}
                  >
                    ${name}
                  </button>`,
              )}
            </div>`
          : nothing
      }
      ${rows.length === 0 ? html`<p class="notice">${t('show.empty')}</p>` : nothing}
      ${
        rows.length > MAX_ROWS
          ? html`<p class="note">${t('show.cut', { shown: MAX_ROWS, total: rows.length })}</p>`
          : nothing
      }
      <div class="sheet" tabindex="0">
        <table>
          <tbody>
            ${rows.slice(0, MAX_ROWS).map(
              (row, index) =>
                html`<tr>
                  <th scope="row">${index + 1}</th>
                  ${Array.from({ length: columns }, (_, i) => html`<td>${row[i] ?? ''}</td>`)}
                </tr>`,
            )}
          </tbody>
        </table>
      </div>`;
  }

  private renderBook(book: Book) {
    const last = book.chapters.length - 1;
    const turn = (label: string, part: number) =>
      html`<button
        type="button"
        ?disabled=${part < 0 || part > last}
        @click=${() => (this.open = part)}
      >
        ${label}
      </button>`;
    return html`<div class="parts">
        ${turn(t('show.previous'), this.open - 1)}
        <select
          aria-label=${t('show.chapter')}
          @change=${(e: Event) => (this.open = Number((e.target as HTMLSelectElement).value))}
        >
          ${book.chapters.map(
            ({ title }, index) =>
              html`<option value=${index} ?selected=${index === this.open}>
                ${title || t('show.chapterNumber', { number: index + 1 })}
              </option>`,
          )}
        </select>
        ${turn(t('show.next'), this.open + 1)}
      </div>
      <iframe
        sandbox=""
        title=${book.chapters[this.open]?.title || this.source.title}
        srcdoc=${book.render(this.open)}
      ></iframe>`;
  }
}

customElements.define('heron-source-preview', HeronSourcePreview);
