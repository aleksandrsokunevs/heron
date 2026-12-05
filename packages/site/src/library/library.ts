import { imagesOf } from '@heron/player/images';
import { FILE_TYPES, SOURCE_KINDS, webAddress, type SourceKind } from '@heron/server/types';
import { html, LitElement, nothing } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import { listDrafts, type Draft } from '../drafts.ts';
import { textField } from '../editor/block-forms.ts';
import { renderMarkdown } from '@heron/player/markdown';
import { loadMe } from '../api.ts';
import '../bar/bar.ts';
import { t } from '../messages.ts';
import '../rich/rich-text.ts';
import type { RichTextEvent } from '../rich/rich-text.ts';
import {
  addLink,
  fileAddress,
  listSources,
  problemOf,
  removeSource,
  updateSource,
  uploadFile,
  type Source,
  type SourceChange,
} from './api.ts';
import './preview.ts';
import { countTags, filterSources, referenceOf, type Filter } from './search.ts';
import './tags.ts';
import type { TagsEvent } from './tags.ts';
import { sourceAddress } from './images.ts';

const SAVE_DELAY = 600;
const LICENCES = [
  'CC-BY-SA-4.0',
  'CC-BY-4.0',
  'CC0-1.0',
  'CC-BY-NC-4.0',
  'Visas tiesības aizsargātas',
];
const ACCEPT = Object.keys(FILE_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

const sizes = new Intl.NumberFormat('lv-LV', { maximumFractionDigits: 1 });
const formatSize = (bytes: number) =>
  bytes < 1_000_000
    ? `${sizes.format(Math.max(1, Math.round(bytes / 1000)))} KB`
    : `${sizes.format(bytes / 1_000_000)} MB`;
const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('lv-LV', { dateStyle: 'long' }).format(new Date(iso));

const valueOf = (event: Event) => (event.target as HTMLInputElement).value;

/** Everything a teacher has collected, with previews, notes and tags. */
export class HeronLibrary extends LitElement {
  static override properties = {
    sources: { state: true },
    filter: { state: true },
    selected: { state: true },
    messages: { state: true },
    wrong: { state: true },
    saving: { state: true },
    dragging: { state: true },
    drafts: { state: true },
    signIn: { state: true },
  };

  /** Null until the server has answered. */
  declare private sources: Source[] | null;
  declare private filter: Filter;
  declare private selected: string;
  declare private messages: string[];
  declare private wrong: boolean;
  declare private saving: boolean;
  declare private dragging: boolean;
  declare private drafts: Draft[];
  /** Without accounts there is nobody to share with. */
  declare private signIn: boolean;

  private pending: { id: string; change: SourceChange } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.sources = null;
    this.filter = { query: '', kind: '', tag: '' };
    this.selected = location.hash.slice(1);
    this.messages = [];
    this.wrong = false;
    this.saving = false;
    this.dragging = false;
    this.drafts = [];
    this.signIn = false;
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.onHashChange);
    window.addEventListener('pagehide', this.onLeave);
    window.addEventListener('paste', this.onPaste);
    window.addEventListener('dragover', this.onDrag);
    window.addEventListener('dragleave', this.onDrag);
    window.addEventListener('drop', this.onDrop);
    void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
    window.removeEventListener('pagehide', this.onLeave);
    window.removeEventListener('paste', this.onPaste);
    window.removeEventListener('dragover', this.onDrag);
    window.removeEventListener('dragleave', this.onDrag);
    window.removeEventListener('drop', this.onDrop);
  }

  private say(messages: string[], wrong = false): void {
    this.messages = messages;
    this.wrong = wrong;
  }

  private fail(error: unknown): void {
    this.say([t(`problem.${problemOf(error)}`)], true);
  }

  private async load(): Promise<void> {
    try {
      void this.loadDrafts();
      this.sources = await listSources();
      this.signIn = (await loadMe()).signIn;
    } catch (error) {
      this.fail(error);
    }
  }

  private async loadDrafts(): Promise<void> {
    // Without them only the list of lessons that use a source is missing.
    this.drafts = await listDrafts().catch(() => []);
  }

  private readonly onHashChange = (): void => {
    void this.save();
    this.selected = location.hash.slice(1);
    void this.loadDrafts();
  };

  private readonly onLeave = (): void => {
    void this.save(true);
  };

  private readonly onPaste = (event: ClipboardEvent): void => {
    const files = [...(event.clipboardData?.files ?? [])];
    // Text is pasted into the field where the cursor is.
    if (files.length === 0) return;
    event.preventDefault();
    const date = new Date().toLocaleString('sv-SE').replace(/\D+/g, '-');
    void this.upload(
      files.map((file) => ({
        file,
        // Every picture from the clipboard has the same name.
        name: /^image\.\w+$/.test(file.name)
          ? t('library.pasted', { date, extension: file.name.replace(/^.*\./, '') })
          : file.name,
      })),
    );
  };

  private readonly onDrag = (event: DragEvent): void => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragging = event.type === 'dragover';
  };

  private readonly onDrop = (event: DragEvent): void => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragging = false;
    void this.upload([...event.dataTransfer.files].map((file) => ({ file, name: file.name })));
  };

  private async upload(files: { file: File; name: string }[]): Promise<void> {
    const notes: string[] = [];
    let added = 0;
    let last = '';
    let wrong = false;
    for (const { file, name } of files) {
      this.say([...notes, t('library.uploading', { file: name })]);
      try {
        const { source, known } = await uploadFile(file, name);
        last = source.id;
        if (known) notes.push(t('library.known', { file: name, title: source.title }));
        else {
          added++;
          this.sources = [source, ...(this.sources ?? [])];
        }
      } catch (error) {
        wrong = true;
        notes.push(t('problem.file', { file: name, problem: t(`problem.${problemOf(error)}`) }));
      }
    }
    this.say([...(added > 0 ? [t('library.added', { count: added })] : []), ...notes], wrong);
    if (last) this.open(last);
  }

  private async createLink(): Promise<void> {
    const url = prompt(t('library.linkPrompt'), 'https://')?.trim();
    if (!url) return;
    if (!webAddress.safeParse(url).success) {
      this.say([t('source.urlWrong')], true);
      return;
    }
    try {
      const source = await addLink(url);
      this.sources = [source, ...(this.sources ?? [])];
      this.say([t('library.added', { count: 1 })]);
      this.open(source.id);
    } catch (error) {
      this.fail(error);
    }
  }

  private open(id: string): void {
    this.filter = { query: '', kind: '', tag: '' };
    location.hash = id;
  }

  /** Shown at once and sent to the server after a pause in typing. */
  private change(source: Source, change: SourceChange): void {
    if (this.pending && this.pending.id !== source.id) void this.save();
    this.sources =
      this.sources?.map((s) => (s.id === source.id ? Object.assign({}, s, change) : s)) ?? null;
    // While it is being corrected, the server keeps the last good value.
    if (change.title !== undefined && !change.title.trim()) return;
    if (change.url && !webAddress.safeParse(change.url).success) return;
    this.pending = { id: source.id, change: { ...this.pending?.change, ...change } };
    this.saving = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), SAVE_DELAY);
  }

  private async save(leaving = false): Promise<void> {
    const { pending } = this;
    if (!pending) return;
    clearTimeout(this.timer);
    this.pending = null;
    try {
      await updateSource(pending.id, pending.change, leaving);
      this.saving = this.pending !== null;
      if (this.wrong) this.say([]);
    } catch (error) {
      this.fail(error);
      // Sent again with the next change; a newer value of the same field wins.
      const newer = this.pending as { id: string; change: SourceChange } | null;
      if (!newer || newer.id === pending.id) {
        this.pending = { id: pending.id, change: { ...pending.change, ...newer?.change } };
      }
    }
  }

  private usedIn(source: Source): Draft[] {
    const address = sourceAddress(source);
    return this.drafts.filter(({ lesson }) => imagesOf(lesson).some(({ src }) => src === address));
  }

  private async discard(source: Source): Promise<void> {
    const lessons = this.usedIn(source).map(({ lesson }) => lesson.title || t('untitled'));
    const question =
      lessons.length > 0
        ? t('source.confirmDeleteUsed', { title: source.title, lessons: lessons.join(', ') })
        : t('source.confirmDelete', { title: source.title });
    const warning = source.shared ? `\n\n${t('source.sharedWarning')}` : '';
    if (!confirm(question + warning)) return;
    if (this.pending?.id === source.id) {
      clearTimeout(this.timer);
      this.pending = null;
      this.saving = false;
    }
    try {
      await removeSource(source.id);
      this.sources = this.sources?.filter(({ id }) => id !== source.id) ?? null;
      location.hash = '';
      this.say([]);
    } catch (error) {
      this.fail(error);
    }
  }

  private async copyReference(source: Source): Promise<void> {
    try {
      await navigator.clipboard.writeText(referenceOf(source));
      this.say([t('source.copied')]);
    } catch {
      prompt(t('source.copyReference'), referenceOf(source));
    }
  }

  private readonly pick = (event: Event): void => {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])].map((file) => ({ file, name: file.name }));
    input.value = '';
    void this.upload(files);
  };

  protected override render() {
    const source = this.sources?.find(({ id }) => id === this.selected);
    return html`<heron-bar current="library" page="library"></heron-bar>
      <div class="library ${source ? 'open' : ''}">
        <header>
          <h1>${t('library.title')}</h1>
          <div class="status ${this.wrong ? 'bad' : ''}" role="status">
            ${this.messages.map((text) => html`<p>${text}</p>`)}
          </div>
          <button type="button" @click=${() => this.createLink()}>${t('library.addLink')}</button>
          <label class="button primary">
            ${t('library.add')}
            <input type="file" multiple accept=${ACCEPT} @change=${this.pick} />
          </label>
        </header>
        ${this.renderList()}
        ${
          source
            ? keyed(source.id, this.renderSource(source))
            : html`<main class="nothing">
                ${
                  this.sources?.length === 0
                    ? html`<div class="empty">
                        <p>${t('library.empty')}</p>
                        <label class="button primary">
                          ${t('library.add')}
                          <input type="file" multiple accept=${ACCEPT} @change=${this.pick} />
                        </label>
                      </div>`
                    : this.sources
                      ? html`<p>${t('library.choose')}</p>`
                      : nothing
                }
                <p>${t('library.formats')}</p>
              </main>`
        }
        ${this.dragging ? html`<div class="drop">${t('library.drop')}</div>` : nothing}
      </div>`;
  }

  private renderList() {
    const { sources, filter } = this;
    const found = filterSources(sources ?? [], filter);
    const tags = countTags(sources ?? []);
    const set = (change: Partial<Filter>) => (this.filter = { ...filter, ...change });
    const kinds = SOURCE_KINDS.filter((kind) => sources?.some((source) => source.kind === kind));
    const total = sources?.length ?? 0;
    return html`<nav aria-label=${t('library.list')}>
      <input
        type="search"
        aria-label=${t('library.search')}
        placeholder=${t('library.searchHint')}
        .value=${live(filter.query)}
        @input=${(e: Event) => set({ query: valueOf(e) })}
      />
      <div class="filters">
        <select
          aria-label=${t('library.kind')}
          .value=${live(filter.kind)}
          @change=${(e: Event) => set({ kind: valueOf(e) as SourceKind | '' })}
        >
          <option value="">${t('library.allKinds')}</option>
          ${kinds.map((kind) => html`<option value=${kind}>${t(`kind.${kind}`)}</option>`)}
        </select>
        <select
          aria-label=${t('library.tag')}
          .value=${live(filter.tag)}
          @change=${(e: Event) => set({ tag: valueOf(e) })}
        >
          <option value="">${t('library.allTags')}</option>
          ${tags.map(
            ([tag, count]) =>
              html`<option value=${tag}>${t('library.tagCount', { tag, count })}</option>`,
          )}
        </select>
        ${
          this.signIn
            ? html`<select
                aria-label=${t('library.scope')}
                .value=${live(filter.scope ?? '')}
                @change=${(e: Event) => set({ scope: valueOf(e) as Filter['scope'] & string })}
              >
                <option value="">${t('library.allScopes')}</option>
                <option value="mine">${t('library.mine')}</option>
                <option value="shared">${t('library.shared')}</option>
              </select>`
            : nothing
        }
      </div>
      <p class="count" role="status">
        ${
          sources === null
            ? this.wrong
              ? nothing
              : t('library.loading')
            : total === 0
              ? t('library.none')
              : found.length === total
                ? t('library.count', { count: total })
                : found.length === 0
                  ? t('library.noneFound')
                  : t('library.found', { count: found.length, total })
        }
      </p>
      <ul>
        ${repeat(
          found,
          ({ id }) => id,
          (source) =>
            html`<li>
              <a
                href=${`#${source.id}`}
                aria-current=${source.id === this.selected ? 'true' : nothing}
              >
                ${
                  source.kind === 'image'
                    ? html`<img src=${fileAddress(source.id)} alt="" loading="lazy" />`
                    : html`<span class="sign ${source.kind}" aria-hidden="true"
                        >${source.file?.name.replace(/^.*\./, '').toUpperCase() ?? 'WWW'}</span
                      >`
                }
                <span>
                  ${source.title || t('untitled')}
                  <small
                    >${[
                      t(`kind.${source.kind}`),
                      ...(source.mine
                        ? source.shared
                          ? [t('source.sharedSign')]
                          : []
                        : [source.owner]),
                      ...source.tags,
                    ].join(' · ')}</small
                  >
                </span>
              </a>
            </li>`,
        )}
      </ul>
    </nav>`;
  }

  private renderSource(source: Source) {
    const facts = { kind: t(`kind.${source.kind}`), date: formatDate(source.createdAt) };
    return html`<main>
        <a class="back" href="#">‹ ${t('bar.library')}</a>
        <heron-source-preview .source=${source}></heron-source-preview>
      </main>
      <aside>
        <p class="facts">
          ${
            source.file
              ? t('source.facts', { ...facts, size: formatSize(source.file.size) })
              : t('source.factsLink', facts)
          }
          ${
            source.mine
              ? html`<span role="status"
                  >${t(this.saving ? 'library.saving' : 'library.saved')}</span
                >`
              : nothing
          }
        </p>
        ${source.mine ? this.renderForm(source) : this.renderDescription(source)}
        ${this.renderUsed(source)} ${this.renderActions(source)}
      </aside>`;
  }

  /** What somebody else has shared can be read and used, but not changed. */
  private renderDescription(source: Source) {
    const rows = (['author', 'rightsHolder', 'license', 'origin'] as const).filter(
      (name) => source[name],
    );
    return html`<h2 class="name">${source.title}</h2>
      <p>${t('source.sharedBy', { owner: source.owner })}</p>
      ${source.tags.length > 0 ? html`<p>${source.tags.join(' · ')}</p>` : nothing}
      ${
        source.notes
          ? html`<div class="text">${unsafeHTML(renderMarkdown(source.notes))}</div>`
          : nothing
      }
      <dl>
        ${rows.map(
          (name) =>
            html`<dt>${t(`source.${name}`)}</dt>
              <dd>${source[name]}</dd>`,
        )}
        ${
          webAddress.safeParse(source.url).success
            ? html`<dt>${t('source.url')}</dt>
                <dd><a href=${source.url} target="_blank" rel="noreferrer">${source.url}</a></dd>`
            : nothing
        }
      </dl>
      ${source.license ? nothing : html`<p class="warning">${t('source.noLicence')}</p>`}`;
  }

  private renderForm(source: Source) {
    const field = (name: 'author' | 'rightsHolder' | 'license' | 'origin') =>
      textField(t(`source.${name}`), source[name], (value) =>
        this.change(source, { [name]: value }),
      );
    const wrongUrl = source.url !== '' && !webAddress.safeParse(source.url).success;
    return html`
      ${textField(t('source.title'), source.title, (title) => this.change(source, { title }))}
      <div class="field">
        <span>${t('source.tags')}</span>
        <heron-tags
          .value=${source.tags}
          .known=${countTags(this.sources ?? []).map(([tag]) => tag)}
          @heron-tags=${(e: TagsEvent) => this.change(source, { tags: e.detail })}
        ></heron-tags>
        <small>${t('source.tagsHint')}</small>
      </div>
      <div class="field">
        <span>${t('source.notes')}</span>
        <heron-rich-text
          .value=${source.notes}
          .label=${t('source.notes')}
          @heron-text=${(e: RichTextEvent) => this.change(source, { notes: e.detail })}
        ></heron-rich-text>
      </div>
      ${
        this.signIn
          ? html`<label class="share">
              <input
                type="checkbox"
                .checked=${live(source.shared)}
                @change=${(e: Event) =>
                  this.change(source, { shared: (e.target as HTMLInputElement).checked })}
              />
              <span>${t('source.share')} <small>${t('source.shareHint')}</small></span>
            </label>`
          : nothing
      }
      <fieldset class="rights-form">
        <legend>${t('source.rights')}</legend>
        ${field('author')} ${field('rightsHolder')}
        <label class="field">
          <span>${t('source.license')}</span>
          <input
            type="text"
            list="source-licences"
            .value=${live(source.license)}
            @input=${(e: Event) => this.change(source, { license: valueOf(e) })}
          />
          <small>${t('source.licenseHint')}</small>
          <datalist id="source-licences">
            ${LICENCES.map((name) => html`<option value=${name}></option>`)}
          </datalist>
        </label>
        ${field('origin')}
        ${textField(
          t('source.url'),
          source.url,
          (url) => this.change(source, { url }),
          wrongUrl ? t('source.urlWrong') : '',
        )}
      </fieldset>
    `;
  }

  private renderUsed(source: Source) {
    const used = this.usedIn(source);
    return used.length > 0
      ? html`<div class="field used">
          <span>${t('source.usedIn')}</span>
          <ul>
            ${used.map(
              ({ id, lesson }) =>
                html`<li>
                  <a href=${`edit.html?draft=${id}`}>${lesson.title || t('untitled')}</a>
                </li>`,
            )}
          </ul>
        </div>`
      : nothing;
  }

  private renderActions(source: Source) {
    return html`<div class="actions">
      ${
        source.file
          ? html`<a class="button" href=${`${fileAddress(source.id)}?download`} download
              >${t('source.download')}</a
            >`
          : nothing
      }
      ${
        source.kind === 'pdf' || source.kind === 'image'
          ? html`<a class="button" href=${fileAddress(source.id)} target="_blank"
              >${t('source.open')}</a
            >`
          : nothing
      }
      <button type="button" @click=${() => this.copyReference(source)}>
        ${t('source.copyReference')}
      </button>
      ${
        source.mine
          ? html`<button type="button" class="danger" @click=${() => this.discard(source)}>
              ${t('source.delete')}
            </button>`
          : nothing
      }
    </div> `;
  }
}

customElements.define('heron-library', HeronLibrary);
