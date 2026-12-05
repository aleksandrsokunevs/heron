import { MODEL_IDS, type ModelId } from '@heron/models';
import icon from '@heron/player/logo/heron-icon.svg';
import { fullSlides } from '@heron/export/slide-size';
import { arrange } from '@heron/player/arrange';
import { imagesOf } from '@heron/player/images';
import {
  lessonFor,
  slidesOf,
  TARGETS,
  TITLE_SLIDE_ID,
  type Block,
  type Lesson,
  type Page,
  type Target,
} from '@heron/schema';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import { downloadHtml, downloadJson } from '../download.ts';
import {
  loadMe,
  loadModels,
  problemOf,
  signInAddress,
  type ApiProblem,
  type ModelLibrary,
} from '../api.ts';
import { OpenDraft, type SaveState } from '../drafts.ts';
import {
  addBlock,
  addPage,
  duplicatePage,
  move,
  removePage,
  rename,
  setVisibility,
  updatePage,
  visibilityOf,
  withField,
  type BlockType,
  type Visibility,
} from '../edit.ts';
import { blockTitle, findProblems, targetProblem, type Problem } from '../issues.ts';
import '../library/image-field.ts';
import type { ImageEvent } from '../library/image-field.ts';
import { ImageError } from '../library/images.ts';
import '../me/me.ts';
import { t } from '../messages.ts';
import type { BlockChoice } from './block-menu.ts';
import './block-menu.ts';
import { renderBlockForm, textArea, textField } from './block-forms.ts';
import { pageLayoutPicker, titleLayoutPicker } from './layout-picker.ts';

/** Typing in one field with shorter pauses is one step for "undo". */
const SAME_STEP = 2000;
const HISTORY = 200;

const LICENCES = ['CC-BY-SA-4.0', 'CC-BY-4.0', 'CC0-1.0'];

type Step = { lesson: Lesson; selected: number };

type PreviewView = 'open' | 'hidden' | 'wide';
const VIEW_KEY = 'heron:preview';

/** On a laptop the form needs the room, so the preview starts hidden there. */
function storedView(): PreviewView {
  const stored = localStorage.getItem(VIEW_KEY);
  if (stored === 'open' || stored === 'hidden' || stored === 'wide') return stored;
  return window.innerWidth >= 1280 ? 'open' : 'hidden';
}

export class HeronEditor extends LitElement {
  static override properties = {
    library: { state: true },
    draftId: { attribute: false },
    lesson: { state: true },
    selected: { state: true },
    target: { state: true },
    history: { state: true },
    state: { state: true },
    message: { state: true },
    readyOpen: { state: true },
    view: { state: true },
    inserting: { state: true },
  };

  declare draftId: string;
  /** Null until the server has answered, and if there is no such draft. */
  declare private lesson: Lesson | null;
  /** Which models the menu offers; null shows every built-in one. */
  declare private library: ModelLibrary | null;
  /** Index of the open page, or -1 for the information about the whole lesson. */
  declare private selected: number;
  declare private target: Target;
  declare private history: Step[];
  declare private state: SaveState | 'loading';
  declare private message: string;
  /** The dialog "Gatavs" is filled only while it is open. */
  declare private readyOpen: boolean;
  /** How much room the preview has; the choice is kept in this browser. */
  declare private view: PreviewView;
  /** Where the menu of blocks is open: the place of the new block in the page. */
  declare private inserting: number | null;

  private draft: OpenDraft | null = null;
  private lastField = '';
  private lastChange = 0;

  constructor() {
    super();
    this.draftId = '';
    this.lesson = null;
    this.selected = 0;
    this.target = 'training';
    this.history = [];
    this.state = 'loading';
    this.message = '';
    this.library = null;
    this.readyOpen = false;
    this.view = storedView();
    this.inserting = null;
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('pagehide', this.onLeave);
    window.addEventListener('online', this.onOnline);
    document.addEventListener('pointerdown', this.outside);
    void this.open();
    // Without the library the menu still has every built-in model.
    loadModels().then(
      (library) => (this.library = library),
      () => {},
    );
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('pagehide', this.onLeave);
    window.removeEventListener('online', this.onOnline);
    document.removeEventListener('pointerdown', this.outside);
    this.draft?.close();
  }

  private async open(): Promise<void> {
    try {
      const draft = await OpenDraft.open((await loadMe()).id, this.draftId);
      this.state = draft ? 'saved' : 'missing';
      if (!draft) return;
      this.draft = draft;
      this.lesson = draft.lesson;
      draft.onUpdate = (state, replaced) => this.onDraft(draft, state, replaced);
    } catch (error) {
      this.state = problemOf(error);
    }
  }

  private onDraft(
    draft: OpenDraft,
    state: SaveState,
    replaced: 'elsewhere' | 'copied' | null,
  ): void {
    this.state = state;
    if (replaced === null) return;
    if (replaced === 'elsewhere') {
      // Changed in another window; continue from there, and "undo" leads back.
      this.remember('');
    } else {
      this.draftId = draft.id;
      history.replaceState(null, '', `?draft=${draft.id}`);
      this.message = t('edit.copied');
    }
    this.lesson = draft.lesson;
    this.selected = Math.min(this.selected, draft.lesson.pages.length - 1);
  }

  private readonly onLeave = (): void => {
    void this.draft?.send(true);
  };

  private readonly onOnline = (): void => {
    void this.draft?.send();
  };

  private remember(field: string): void {
    if (!this.lesson) return;
    const now = Date.now();
    const sameStep = field !== '' && field === this.lastField && now - this.lastChange < SAME_STEP;
    this.lastField = field;
    this.lastChange = now;
    if (sameStep) return;
    this.history = [...this.history, { lesson: this.lesson, selected: this.selected }].slice(
      -HISTORY,
    );
  }

  /** `field` is given while typing; every other change is shown at once and undone on its own. */
  private change(lesson: Lesson, field = '', selected = this.selected): void {
    this.remember(field);
    this.apply(lesson, selected, field !== '');
  }

  private apply(lesson: Lesson, selected: number, later: boolean): void {
    this.lesson = lesson;
    this.selected = selected;
    this.message = '';
    this.draft?.change(lesson, later);
  }

  private undo(): void {
    const step = this.history.at(-1);
    if (!step) return;
    this.history = this.history.slice(0, -1);
    this.lastField = '';
    this.apply(step.lesson, step.selected, false);
  }

  private shows(target: Target, index: number): boolean {
    const id = this.lesson?.pages[index]?.id;
    return (
      !this.lesson ||
      id === undefined ||
      lessonFor(this.lesson, target).pages.some((page) => page.id === id)
    );
  }

  /** A page that only one file has should be seen at once when it is opened. */
  protected override willUpdate(changed: PropertyValues): void {
    const opened = changed.has('selected') || changed.get('lesson') === null;
    if (!opened || this.shows(this.target, this.selected)) return;
    this.target = TARGETS.find((target) => this.shows(target, this.selected)) ?? this.target;
  }

  protected override updated(changed: PropertyValues): void {
    const { lesson } = this;
    if (!lesson) return;
    document.title = t('edit.title', { title: lesson.title || t('untitled') });
    if (changed.has('selected') || changed.has('lesson')) this.showInPreview();
  }

  /** Page that belongs to the open form; the lesson itself is seen on the opening slide. */
  private get previewId(): string | undefined {
    if (this.selected >= 0) return this.lesson?.pages[this.selected]?.id;
    return this.lesson?.titleSlide && this.target === 'presentation' ? TITLE_SLIDE_ID : undefined;
  }

  private showInPreview(): void {
    const id = this.previewId;
    const preview = this.querySelector('iframe')?.contentWindow;
    if (id === undefined || !preview) return;
    const address = new URL(preview.location.href);
    if (address.protocol === 'about:' || address.hash === `#${id}`) return;
    address.hash = id;
    // Replaced, so that "back" in the browser leaves the editor.
    preview.location.replace(address.href);
  }

  /** A click outside the open menu of blocks closes it. */
  private readonly outside = (event: Event) => {
    if (this.inserting === null) return;
    if (!(event.target as Element).closest?.('.insert.open')) this.inserting = null;
  };

  private async select(index: number): Promise<void> {
    this.selected = index;
    this.inserting = null;
    this.lastField = '';
    await this.updateComplete;
    this.querySelector('.form')?.scrollTo(0, 0);
  }

  private async addBlock(
    type: BlockType,
    model?: ModelId,
    file?: unknown,
    at?: number,
  ): Promise<void> {
    if (!this.lesson) return;
    this.inserting = null;
    this.change(addBlock(this.lesson, this.selected, type, model, file, at));
    await this.updateComplete;
    const blocks = [...this.querySelectorAll('.block')];
    const block = at === undefined ? blocks.at(-1) : blocks[at];
    block?.scrollIntoView({ block: 'nearest' });
    block
      ?.querySelector<HTMLElement>(
        '.body :is(heron-rich-text, heron-formula, heron-image-field, textarea, select, input)',
      )
      ?.focus();
  }

  private async download(target: Target | 'source'): Promise<void> {
    const { lesson } = this;
    if (!lesson) return;
    this.message = '';
    try {
      await (target === 'source' ? downloadJson(lesson) : downloadHtml(lesson, target));
    } catch (error) {
      this.message =
        error instanceof ImageError ? this.explainImage(lesson, error) : t('edit.downloadFailed');
    }
  }

  private explainImage(lesson: Lesson, { src, problem }: ImageError): string {
    const path = imagesOf(lesson).find((image) => image.src === src)?.path ?? '';
    const page = /^pages\[(\d+)\]/.exec(path)?.[1];
    return t('edit.imageFailed', {
      where:
        page === undefined ? t('where.titleSlide') : t('where.page', { number: Number(page) + 1 }),
      problem: t(`problem.${problem}`),
    });
  }

  protected override render() {
    const { lesson } = this;
    if (!lesson) {
      if (this.state === 'loading') return nothing;
      return html`<main class="missing">
        <p>
          ${this.state === 'missing' ? t('edit.missing') : t(`problem.${this.state as ApiProblem}`)}
        </p>
        <a class="button" href="./">${t('edit.back')}</a>
      </main>`;
    }
    const problems = findProblems(lesson);
    return html`<div class="editor preview-${this.view}">
      ${this.renderHeader(lesson)} ${this.renderPages(lesson, problems)}
      <main class="form">
        ${problems.length > 0 ? this.renderProblems(problems) : nothing}
        ${this.selected < 0 ? this.renderSettings(lesson) : this.renderPage(lesson)}
      </main>
      ${this.renderPreview()} ${this.renderReady(lesson, problems)}
    </div>`;
  }

  private get ready(): HTMLDialogElement | null {
    return this.querySelector('dialog.ready');
  }

  private renderHeader(lesson: Lesson) {
    return html`<header class="editor-bar">
      <a class="home" href="./">
        <img src=${icon} alt=${t('bar.home')} width="32" height="32" />
      </a>
      <h1>${lesson.title || t('untitled')}</h1>
      ${this.renderStatus()}
      <button
        type="button"
        title=${t('edit.undoHint')}
        ?disabled=${this.history.length === 0}
        @click=${() => this.undo()}
      >
        ${t('edit.undo')}
      </button>
      <button
        type="button"
        class="toggle"
        aria-pressed=${this.view === 'hidden' ? 'false' : 'true'}
        aria-controls="preview"
        @click=${() => this.setView(this.view === 'hidden' ? 'open' : 'hidden')}
      >
        ${t('preview.label')}
      </button>
      <button
        type="button"
        class="primary"
        aria-haspopup="dialog"
        @click=${async () => {
          this.message = '';
          this.readyOpen = true;
          await this.updateComplete;
          this.ready?.showModal();
        }}
      >
        ${t('ready.open')}
      </button>
      <heron-me page="edit"></heron-me>
    </header>`;
  }

  /** The check of the whole lesson and its three files, with whom each one is for. */
  private renderReady(lesson: Lesson, problems: Problem[]) {
    const close = () => this.ready?.close();
    const file = (target: Target | 'source') => {
      const own = target === 'source' ? undefined : targetProblem(lesson, target);
      const blocked = target !== 'source' && (problems.length > 0 || own !== undefined);
      const reason = own ?? (blocked ? t('ready.fixFirst') : undefined);
      return html`<li>
        <div>
          <h3>${t(`edit.${target}`)}</h3>
          <p>${t(`ready.${target}`)}</p>
          ${reason ? html`<p class="reason">${reason}</p>` : nothing}
        </div>
        <div class="file-actions">
          ${
            target === 'source'
              ? nothing
              : html`<a
                  class="button"
                  href=${`preview-${target}.html?draft=${this.draftId}`}
                  target="_blank"
                  aria-label=${t('ready.openNamed', { file: t(`edit.${target}`) })}
                  >${t('ready.see')}</a
                >`
          }
          <button
            type="button"
            class=${target === 'source' ? '' : 'primary'}
            data-download=${target}
            ?disabled=${blocked}
            aria-label=${t('ready.downloadNamed', { file: t(`edit.${target}`) })}
            @click=${() => this.download(target)}
          >
            ${t('ready.download')}
          </button>
        </div>
      </li>`;
    };
    if (!this.readyOpen) {
      return html`<dialog class="dialog ready" aria-labelledby="ready-title"></dialog>`;
    }
    return html`<dialog
      class="dialog ready"
      aria-labelledby="ready-title"
      @close=${() => (this.readyOpen = false)}
    >
      <h2 id="ready-title">${t('ready.title')}</h2>
      ${
        problems.length > 0
          ? html`<section class="problems ready-problems" aria-labelledby="ready-problems">
              <h3 id="ready-problems">${t('edit.problems', { count: problems.length })}</h3>
              <ul>
                ${problems.map(
                  ({ page, text }) =>
                    html`<li>
                      <button
                        type="button"
                        @click=${() => {
                          close();
                          void this.select(page ?? -1);
                        }}
                      >
                        ${text}
                      </button>
                    </li>`,
                )}
              </ul>
            </section>`
          : html`<p class="all-good">${t('ready.good')}</p>`
      }
      <p class="wrong" role="alert">${this.message}</p>
      <ul class="files">
        ${TARGETS.map(file)} ${file('source')}
      </ul>
      <div class="buttons">
        <button type="button" @click=${close}>${t('ready.close')}</button>
      </div>
    </dialog>`;
  }

  private renderStatus() {
    const { state } = this;
    const good = state === 'saved' || state === 'saving' || state === 'loading';
    return html`<span class="status ${good && !this.message ? '' : 'bad'}" role="status">
      ${
        good
          ? this.message || t(state === 'saved' ? 'edit.saved' : 'edit.saving')
          : state === 'login'
            ? html`${t('edit.signedOut')}
                <a href=${signInAddress()} target="_blank">${t('login.enter')}</a>`
            : t('edit.notSaved', { problem: t(`problem.${state}`) })
      }
    </span>`;
  }

  private renderProblems(problems: Problem[]) {
    return html`<section class="problems" aria-labelledby="problems">
      <h2 id="problems">${t('edit.problems', { count: problems.length })}</h2>
      <ul>
        ${problems.map(
          ({ page, text }) =>
            html`<li>
              <button type="button" @click=${() => this.select(page ?? -1)}>${text}</button>
            </li>`,
        )}
      </ul>
    </section>`;
  }

  private renderPages(lesson: Lesson, problems: Problem[]) {
    const { selected } = this;
    const item = (index: number, content: unknown) => {
      const wrong = problems.some((problem) => (problem.page ?? -1) === index);
      return html`<button
        type="button"
        class="item ${wrong ? 'wrong' : ''}"
        aria-current=${index === selected ? 'page' : nothing}
        @click=${() => this.select(index)}
      >
        ${content}
      </button>`;
    };
    const tool = (label: string, sign: string, disabled: boolean, action: () => void) =>
      html`<button
        type="button"
        class="icon"
        aria-label=${label}
        title=${label}
        ?disabled=${disabled}
        @click=${action}
      >
        ${sign}
      </button>`;
    const moveTo = (to: number) =>
      this.change({ ...lesson, pages: move(lesson.pages, selected, to) }, '', to);
    const last = lesson.pages.length - 1;
    return html`<nav aria-label=${t('pages.label')}>
      ${item(-1, t('pages.settings'))}
      <ol>
        ${repeat(
          lesson.pages,
          (page) => page.id,
          (page, index) => {
            const visibility = visibilityOf(page);
            return html`<li>
              ${item(
                index,
                html`<span>${index + 1}.</span>
                  <span
                    >${page.title || t('untitled')}
                    ${
                      visibility === 'both'
                        ? nothing
                        : html`<small>${t(`pages.only.${visibility}`)}</small>`
                    }</span
                  >`,
              )}
            </li>`;
          },
        )}
      </ol>
      <div class="tools">
        ${tool(t('pages.up'), '↑', selected < 1, () => moveTo(selected - 1))}
        ${tool(t('pages.down'), '↓', selected < 0 || selected === last, () => moveTo(selected + 1))}
        ${tool(t('pages.duplicate'), '⧉', selected < 0, () =>
          this.change(duplicatePage(lesson, selected), '', selected + 1),
        )}
        ${tool(t('pages.remove'), '✕', selected < 0 || last === 0, () =>
          this.change(removePage(lesson, selected), '', Math.min(selected, last - 1)),
        )}
      </div>
      <button
        type="button"
        @click=${() => {
          const index = selected < 0 ? lesson.pages.length : selected + 1;
          this.change(addPage(lesson, index), '', index);
        }}
      >
        ${t('pages.add')}
      </button>
    </nav>`;
  }

  private renderSettings(lesson: Lesson) {
    const { meta } = lesson;
    const setMeta = (change: Partial<Lesson['meta']>, field: string) =>
      this.change({ ...lesson, meta: { ...meta, ...change } }, field);
    const value = (event: Event) => (event.target as HTMLInputElement).value;
    return html`<h2>${t('pages.settings')}</h2>
      ${textField(t('field.title'), lesson.title, (title) =>
        this.change(rename(lesson, title), 'title'),
      )}
      ${textArea(
        t('field.goal'),
        lesson.goal ?? '',
        (goal) => this.change(withField(lesson, 'goal', goal.trim() ? goal : undefined), 'goal'),
        t('field.goalHint'),
      )}
      <label class="field">
        <span>${t('field.date')}</span>
        <input
          type="date"
          .value=${live(lesson.date ?? '')}
          @change=${(e: Event) =>
            this.change(withField(lesson, 'date', value(e) || undefined), 'date')}
        />
        <small>${t('field.dateHint')}</small>
      </label>
      ${this.renderTitleSlide(lesson)}
      <h3>${t('settings.rights')}</h3>
      ${textField(
        t('field.id'),
        lesson.id,
        (id) => this.change({ ...lesson, id }, 'id'),
        `${lesson.id}.html, ${lesson.id}-prezentacija.html`,
      )}
      <label class="field">
        <span>${t('field.authors')}</span>
        <input
          type="text"
          .value=${meta.authors.join(', ')}
          @input=${(e: Event) => {
            const authors = value(e)
              .split(',')
              .map((name) => name.trim())
              .filter(Boolean);
            setMeta({ authors }, 'authors');
          }}
        />
        <small>${t('field.authorsHint')}</small>
      </label>
      ${textField(t('field.rightsHolder'), meta.rightsHolder, (rightsHolder) =>
        setMeta({ rightsHolder }, 'rightsHolder'),
      )}
      <label class="field">
        <span>${t('field.license')}</span>
        <input
          type="text"
          list="licences"
          .value=${live(meta.license)}
          @input=${(e: Event) => setMeta({ license: value(e) }, 'license')}
        />
        <datalist id="licences">
          ${LICENCES.map((name) => html`<option value=${name}></option>`)}
        </datalist>
      </label>
      ${textField(
        t('field.origin'),
        meta.origin ?? '',
        (origin) =>
          this.change(
            { ...lesson, meta: withField(meta, 'origin', origin.trim() ? origin : undefined) },
            'origin',
          ),
        t('field.originHint'),
      )}
      <label class="field">
        <span>${t('field.createdAt')}</span>
        <input
          type="date"
          .value=${live(meta.createdAt)}
          @change=${(e: Event) => setMeta({ createdAt: value(e) }, 'createdAt')}
        />
      </label>`;
  }

  private renderVisibility(value: Visibility, label: string, change: (value: Visibility) => void) {
    return html`<select
      class="visibility"
      aria-label=${label}
      .value=${live(value)}
      @change=${(e: Event) => change((e.target as HTMLSelectElement).value as Visibility)}
    >
      ${(['both', ...TARGETS] as const).map(
        (option) =>
          html`<option value=${option} ?selected=${option === value}>
            ${t(`visible.${option}`)}
          </option>`,
      )}
    </select>`;
  }

  private renderPage(lesson: Lesson) {
    const index = this.selected;
    const page = lesson.pages[index];
    if (!page) return nothing;
    const slides = slidesOf(lessonFor(lesson, 'presentation'));
    const tooFull = fullSlides(lesson).some(({ slide }) => slides[slide - 1]?.id === page.id);
    const setBlocks = (blocks: Block[], field = '') =>
      this.change(
        updatePage(lesson, index, (p) => ({ ...p, blocks })),
        field,
      );
    return html`<div class="page-fields">
        ${textField(t('field.title'), page.title, (title) =>
          this.change(
            updatePage(lesson, index, (p) => ({ ...p, title })),
            `title-${page.id}`,
          ),
        )}
        <label class="field">
          <span>${t('visible.label')}</span>
          ${this.renderVisibility(visibilityOf(page), t('visible.label'), (value) =>
            this.change(updatePage(lesson, index, (p) => setVisibility(p, value))),
          )}
        </label>
      </div>
      ${this.renderPageLayout(page, (change) => this.change(updatePage(lesson, index, change)))}
      ${tooFull ? html`<p class="warning">${t('pages.tooFull')}</p>` : nothing}
      ${repeat(
        page.blocks,
        (block) => block.id,
        (block, b) =>
          html`${this.renderBlock(block, b, page.blocks, setBlocks)}
          ${b < page.blocks.length - 1 ? this.renderInsert(b + 1, blockTitle(block)) : nothing}`,
      )}
      ${this.renderInsert(page.blocks.length, null)}`;
  }

  /** A "+" between blocks, or the button at the end of the page, and the menu where it is open. */
  private renderInsert(at: number, after: string | null) {
    const open = this.inserting === at;
    const hidden = this.library?.choice.hidden ?? [];
    const picked = this.library?.choice.picked ?? [];
    return html`<div class="insert ${after === null ? 'at-end' : ''} ${open ? 'open' : ''}">
      <button
        type="button"
        class=${after === null ? 'add-block' : 'plus'}
        aria-expanded=${open ? 'true' : 'false'}
        aria-label=${after === null ? nothing : t('menu.after', { block: after })}
        @click=${() => (this.inserting = open ? null : at)}
      >
        ${after === null ? t('menu.add') : html`<span aria-hidden="true">+</span>`}
      </button>
      ${
        open
          ? html`<heron-block-menu
              .models=${MODEL_IDS.filter((id) => id !== 'custom' && !hidden.includes(id))}
              .own=${(this.library?.models ?? []).filter((m) => picked.includes(m.id))}
              @heron-pick=${({ detail }: CustomEvent<BlockChoice>) =>
                void this.addBlock(detail.type, detail.model, detail.file, at)}
              @heron-close=${() => this.closeMenu(true)}
              @heron-leave=${() => this.closeMenu(false)}
            ></heron-block-menu>`
          : nothing
      }
    </div>`;
  }

  private async closeMenu(focus: boolean): Promise<void> {
    const at = this.inserting;
    this.inserting = null;
    await this.updateComplete;
    if (focus && at !== null)
      this.querySelectorAll<HTMLElement>('.insert > button')[at === 0 ? 0 : at - 1]?.focus();
  }

  /** A slide with a model is always divided in the same way, so there is nothing to choose. */
  private renderPageLayout(page: Page, change: (update: (page: Page) => Page) => void) {
    const onSlide = (block: Block) => visibilityOf(block) !== 'training';
    const blocks = page.blocks.filter(onSlide);
    if (visibilityOf(page) === 'training' || blocks.some((b) => b.type === 'model')) return nothing;
    const { layout } = page;
    const missing = layout && arrange({ ...page, blocks }).columns.length < 2;
    return html`${pageLayoutPicker(layout, (next) => {
      this.target = 'presentation';
      change((p) => withField(p, 'layout', next));
    })}
    ${missing && layout !== 'columns' ? html`<p class="hint">${t('layout.imageHint')}</p>` : nothing}
    ${layout === 'columns' ? html`<p class="hint">${t('layout.columnsHint')}</p>` : nothing}`;
  }

  private renderTitleSlide(lesson: Lesson) {
    const { titleSlide } = lesson;
    return html`${titleLayoutPicker(titleSlide?.layout, (layout) => {
        this.target = 'presentation';
        this.change(withField(lesson, 'titleSlide', layout && { ...titleSlide, layout }));
      })}
      <p class="hint">${t('layout.titleHint')}</p>
      ${
        titleSlide?.layout === 'picture'
          ? html`<heron-image-field
              .src=${titleSlide.image?.src ?? ''}
              @heron-image=${({ detail: { src, credit } }: ImageEvent) =>
                this.change({
                  ...lesson,
                  titleSlide: { ...titleSlide, image: { src, ...(credit && { credit }) } },
                })}
            ></heron-image-field>`
          : nothing
      }`;
  }

  private renderBlock(
    block: Block,
    index: number,
    blocks: Block[],
    setBlocks: (blocks: Block[], field?: string) => void,
  ) {
    const type = blockTitle(block);
    const tool = (
      name: 'up' | 'down' | 'remove',
      sign: string,
      disabled: boolean,
      next: () => Block[],
    ) =>
      html`<button
        type="button"
        class="icon"
        aria-label=${t(`block.${name}`, { type })}
        ?disabled=${disabled}
        @click=${() => setBlocks(next())}
      >
        ${sign}
      </button>`;
    return html`<section class="block ${block.type}" aria-label=${type}>
      <header>
        <h3>${type}</h3>
        ${
          block.type === 'teacherNote'
            ? html`<small>${t('visible.note')}</small>`
            : this.renderVisibility(
                visibilityOf(block),
                `${type}: ${t('visible.label')}`,
                (value) => setBlocks(blocks.with(index, setVisibility(block, value))),
              )
        }
        ${tool('up', '↑', index === 0, () => move(blocks, index, index - 1))}
        ${tool('down', '↓', index === blocks.length - 1, () => move(blocks, index, index + 1))}
        ${tool('remove', '✕', false, () => blocks.toSpliced(index, 1))}
      </header>
      <div class="body">
        ${renderBlockForm(block, (next, field) =>
          setBlocks(blocks.with(index, next), `${field}-${block.id}`),
        )}
      </div>
    </section>`;
  }

  private setView(view: PreviewView): void {
    this.view = view;
    localStorage.setItem(VIEW_KEY, view);
  }

  private renderPreview() {
    const { target } = this;
    const address = `preview-${target}.html?draft=${this.draftId}`;
    const id = this.previewId;
    return html`<aside
      id="preview"
      class="preview ${target}"
      aria-label=${t('preview.label')}
      ?hidden=${this.view === 'hidden'}
    >
      <header>
        ${TARGETS.map(
          (option) =>
            html`<button
              type="button"
              data-preview=${option}
              aria-pressed=${option === target}
              @click=${() => (this.target = option)}
            >
              ${t(`edit.${option}`)}
            </button>`,
        )}
        <button
          type="button"
          class="wide"
          aria-pressed=${this.view === 'wide' ? 'true' : 'false'}
          @click=${() => this.setView(this.view === 'wide' ? 'open' : 'wide')}
        >
          ${t('preview.wide')}
        </button>
        <a href=${id ? `${address}#${id}` : address} target="_blank">${t('preview.full')}</a>
      </header>
      ${
        this.shows(target, this.selected)
          ? nothing
          : html`<p class="warning">${t(`preview.notHere.${target}`)}</p>`
      }
      <iframe
        title=${t('preview.label')}
        src=${`${address}&embedded`}
        @load=${() => this.showInPreview()}
      ></iframe>
    </aside>`;
  }
}

customElements.define('heron-editor', HeronEditor);
