import '@heron/models/pid/element';
import { validateLesson, type Lesson, type Target } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { downloadSample } from '../download.ts';
import { loadMe, problemOf } from '../api.ts';
import {
  createDraft,
  listDrafts,
  moveOldDrafts,
  oldDrafts,
  removeDraft,
  saveForgotten,
  type Draft,
  type OldDraft,
} from '../drafts.ts';
import { isEditable, newLesson } from '../edit.ts';
import { storeImages } from '../library/images.ts';
import '../bar/bar.ts';
import { t } from '../messages.ts';
import { LESSONS } from '../lessons.ts';
import { plain } from '../plain.ts';
import type { HeronAiDraft } from './ai-draft.ts';
import './ai-draft.ts';
import { renderSample } from './sample.ts';

const SHOWN_ISSUES = 5;
/** Above this many drafts the list gets a search field. */
const SEARCH_FROM = 9;

const DEMO = {
  config: { kp: 4, ki: 0.6, kd: 0, plantGain: 1, tau: 5, deadTime: 0.8, duration: 30 },
  locked: ['plantGain', 'tau', 'deadTime', 'setpoint', 'uMin', 'uMax', 'duration'],
  ranges: { kp: { max: 10 }, ki: { max: 2 }, kd: { max: 5 } },
};

/** Local date, because at night UTC is still on the day before. */
const today = () => new Date().toLocaleDateString('sv-SE');

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('lv-LV', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));

export class HeronStart extends LitElement {
  static override properties = {
    drafts: { state: true },
    old: { state: true },
    errors: { state: true },
    query: { state: true },
    choosing: { state: true },
    dialogError: { state: true },
  };

  /** Null until the server has answered. */
  declare private drafts: Draft[] | null;
  declare private old: OldDraft[];
  declare private errors: string[];
  declare private query: string;
  /** The dialog "Jauna nodarbība" is open. */
  declare private choosing: boolean;
  declare private dialogError: string;

  constructor() {
    super();
    this.drafts = null;
    this.old = oldDrafts();
    this.errors = [];
    this.query = '';
    this.choosing = false;
    this.dialogError = '';
  }

  private get dialog(): HTMLDialogElement | null {
    return this.querySelector('dialog.new-lesson');
  }

  private async choose(): Promise<void> {
    this.dialogError = '';
    this.choosing = true;
    await this.updateComplete;
    this.dialog?.showModal();
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Also when coming back with the "back" button, which may show this page as it was.
    window.addEventListener('pageshow', this.refresh);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('pageshow', this.refresh);
  }

  private readonly refresh = (): void => {
    void this.attempt(async () => {
      const { id } = await loadMe();
      await saveForgotten(id);
      this.drafts = await listDrafts();
    });
  };

  private async attempt(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.errors = [t(`problem.${problemOf(error)}`)];
    }
  }

  private edit(lesson: Lesson): Promise<void> {
    return this.attempt(async () => {
      const id = await createDraft((await loadMe()).id, lesson);
      location.assign(`edit.html?draft=${id}`);
    });
  }

  private async create(): Promise<void> {
    const author =
      this.drafts?.flatMap(({ lesson }) => lesson.meta.authors).find(Boolean) ??
      (await loadMe().catch(() => null))?.name ??
      '';
    await this.edit(newLesson(author, today()));
  }

  private moveOld(): Promise<void> {
    return this.attempt(async () => {
      try {
        await moveOldDrafts((await loadMe()).id);
      } finally {
        this.old = oldDrafts();
        this.drafts = await listDrafts();
      }
    });
  }

  private async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    const heading = t('start.importFailed', { file: file.name });
    let data: unknown;
    try {
      data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    } catch {
      this.errors = [heading, t('start.notJson')];
      return;
    }
    if (isEditable(data)) {
      await this.edit(await storeImages(data));
      return;
    }
    const result = validateLesson(data);
    const issues = result.ok ? [] : result.issues.map(({ path, message }) => `${path}: ${message}`);
    const rest = issues.length - SHOWN_ISSUES;
    this.errors = [
      heading,
      ...issues.slice(0, SHOWN_ISSUES),
      ...(rest > 0 ? [t('start.more', { count: rest })] : []),
    ];
  }

  private async download(lesson: Lesson, target: Target): Promise<void> {
    this.errors = [];
    this.dialogError = '';
    try {
      await downloadSample(lesson, target);
    } catch {
      if (this.choosing) this.dialogError = t('start.downloadFailed');
      else this.errors = [t('start.downloadFailed')];
    }
  }

  private discard({ id, lesson }: Draft): void {
    const title = lesson.title || t('untitled');
    if (!confirm(t('start.confirmDelete', { title }))) return;
    void this.attempt(async () => {
      await removeDraft((await loadMe()).id, id);
      this.drafts = await listDrafts();
    });
  }

  protected override render() {
    return html`<heron-bar current="lessons" page="start"></heron-bar>
      <div class="start">
        <header class="page-head">
          <h1>${t('start.title')}</h1>
          <p>${t('start.intro')}</p>
          <div class="actions">
            <button
              type="button"
              class="primary"
              aria-haspopup="dialog"
              @click=${() => this.choose()}
            >
              ${t('start.new')}
            </button>
            <label class="button">
              ${t('start.import')}
              <input type="file" accept=".json,application/json" @change=${this.importFile} />
            </label>
          </div>
          <div role="alert">
            ${
              this.errors.length > 0
                ? html`<div class="errors">${this.errors.map((text) => html`<p>${text}</p>`)}</div>`
                : nothing
            }
          </div>
        </header>
        <main>
          ${
            this.drafts?.length === 0 && this.old.length === 0
              ? this.renderFirst()
              : html`<section aria-labelledby="drafts">
                  <h2 id="drafts">${t('start.drafts')}</h2>
                  ${this.old.length > 0 ? this.renderOld() : nothing} ${this.renderDrafts()}
                  <p class="note">${t('start.draftsNote')}</p>
                </section>`
          }
        </main>
      </div>
      ${this.renderChoice()}
      <heron-ai-draft
        @lesson=${(event: CustomEvent<Lesson>) => void this.edit(event.detail)}
      ></heron-ai-draft>`;
  }

  private get sampleActions() {
    return {
      start: (lesson: Lesson) => void this.edit(lesson),
      download: (lesson: Lesson, target: Target) => void this.download(lesson, target),
    };
  }

  /** No drafts yet: the samples are right on the page, and a model to try. */
  private renderFirst() {
    return html`<section class="first" aria-labelledby="first">
        <h2 id="first">${t('start.firstTitle')}</h2>
        <p>${t('start.firstText')}</p>
        <div class="samples">
          ${LESSONS.map((lesson) => renderSample(lesson, this.sampleActions))}
        </div>
        <p>
          <button type="button" @click=${() => this.create()}>${t('start.blankInstead')}</button>
        </p>
      </section>
      <section class="try" aria-labelledby="try">
        <h2 id="try">${t('start.try')}</h2>
        <p>${t('start.tryText')}</p>
        <heron-pid-step
          .config=${DEMO.config}
          .locked=${DEMO.locked}
          .ranges=${DEMO.ranges}
        ></heron-pid-step>
      </section>`;
  }

  private renderChoice() {
    if (!this.choosing) return nothing;
    const close = () => this.dialog?.close();
    const actions = this.sampleActions;
    return html`<dialog
      class="dialog wide new-lesson"
      aria-labelledby="new-title"
      @close=${() => (this.choosing = false)}
    >
      <h2 id="new-title">${t('start.new')}</h2>
      <div class="blank">
        <button type="button" class="primary" @click=${() => this.create()}>
          ${t('start.blank')}
        </button>
        <p>${t('start.blankText')}</p>
      </div>
      <div class="blank">
        <button
          type="button"
          aria-haspopup="dialog"
          @click=${() => {
            close();
            void this.querySelector<HeronAiDraft>('heron-ai-draft')?.open();
          }}
        >
          ${t('start.ai')}
        </button>
        <p>${t('start.aiText')}</p>
      </div>
      <section aria-labelledby="samples">
        <h3 id="samples">${t('start.lessons')}</h3>
        <p>${t('start.samplesText')}</p>
        <div class="samples">${LESSONS.map((lesson) => renderSample(lesson, actions))}</div>
      </section>
      <p class="wrong" role="alert">${this.dialogError}</p>
      <div class="buttons">
        <label class="button file aside">
          ${t('start.import')}
          <input
            type="file"
            accept=".json,application/json"
            @change=${(event: Event) => {
              close();
              void this.importFile(event);
            }}
          />
        </label>
        <button type="button" @click=${close}>${t('start.close')}</button>
      </div>
    </dialog>`;
  }

  private renderDrafts() {
    const { drafts } = this;
    if (drafts === null) return nothing;
    if (drafts.length === 0) return html`<p>${t('start.noDrafts')}</p>`;
    const wanted = plain(this.query.trim());
    const found = drafts.filter(
      ({ lesson }) => !wanted || plain(lesson.title || t('untitled')).includes(wanted),
    );
    return html`${
      drafts.length >= SEARCH_FROM
        ? html`<label class="search">
            <span>${t('start.search')}</span>
            <input
              type="search"
              .value=${this.query}
              @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
            />
          </label>`
        : nothing
    }
    ${
      found.length === 0
        ? html`<p role="status">${t('start.notFound', { query: this.query.trim() })}</p>`
        : html`<ul class="drafts">
            ${found.map((draft) => this.renderDraft(draft))}
          </ul>`
    }`;
  }

  private renderOld() {
    return html`<div class="warning old">
      <p>${t('start.old', { count: this.old.length })}</p>
      <ul>
        ${this.old.map(({ lesson }) => html`<li>${lesson.title || t('untitled')}</li>`)}
      </ul>
      <button type="button" @click=${() => this.moveOld()}>${t('start.moveOld')}</button>
    </div>`;
  }

  private renderDraft(draft: Draft) {
    const title = draft.lesson.title || t('untitled');
    return html`<li>
      <a href=${`edit.html?draft=${draft.id}`}>${title}</a>
      <span>${t('start.changed', { date: formatDate(draft.updatedAt) })}</span>
      <button
        type="button"
        aria-label=${t('start.deleteNamed', { title })}
        @click=${() => this.discard(draft)}
      >
        ${t('start.delete')}
      </button>
    </li>`;
  }
}

customElements.define('heron-start', HeronStart);
