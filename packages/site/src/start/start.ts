import '@heron/models/pid/element';
import {
  lessonFor,
  slidesOf,
  TARGETS,
  validateLesson,
  type Lesson,
  type Target,
} from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { downloadSample } from '../download.ts';
import { listDrafts, newDraftId, removeDraft, saveDraft, type Draft } from '../drafts.ts';
import { isEditable, newLesson } from '../edit.ts';
import { storeImages } from '../library/images.ts';
import { t } from '../messages.ts';
import wordmark from '@heron/player/logo/heron-wordmark.svg';
import { LESSONS } from '../lessons.ts';

const SHOWN_ISSUES = 5;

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
    errors: { state: true },
  };

  declare private drafts: Draft[];
  declare private errors: string[];

  constructor() {
    super();
    this.drafts = listDrafts();
    this.errors = [];
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('storage', this.refresh);
    // Coming back with the "back" button may show this page as it was before editing.
    window.addEventListener('pageshow', this.refresh);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('storage', this.refresh);
    window.removeEventListener('pageshow', this.refresh);
  }

  private readonly refresh = (): void => {
    this.drafts = listDrafts();
  };

  private edit(lesson: Lesson): void {
    const id = newDraftId();
    if (saveDraft(id, lesson)) location.assign(`edit.html?draft=${id}`);
    else this.errors = [t('start.storage')];
  }

  private create(): void {
    const author = this.drafts.flatMap(({ lesson }) => lesson.meta.authors).find(Boolean) ?? '';
    this.edit(newLesson(author, today()));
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
      this.edit(await storeImages(data));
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
    try {
      await downloadSample(lesson, target);
    } catch {
      this.errors = [t('start.downloadFailed')];
    }
  }

  private discard({ id, lesson }: Draft): void {
    const title = lesson.title || t('untitled');
    if (!confirm(t('start.confirmDelete', { title }))) return;
    removeDraft(id);
    this.refresh();
  }

  protected override render() {
    return html`<div class="start">
      <header>
        <p class="brand"><img src=${wordmark} alt=${t('site.title')} width="124" height="50" /></p>
        <h1>${t('start.heading')}</h1>
        <p class="intro">${t('start.intro')}</p>
        <div class="actions">
          <button type="button" class="primary" @click=${() => this.create()}>
            ${t('start.new')}
          </button>
          <label class="button">
            ${t('start.import')}
            <input type="file" accept=".json,application/json" @change=${this.importFile} />
          </label>
          <a class="button" href="library.html">${t('start.library')}</a>
          <a class="button" href="brand.html">${t('start.brand')}</a>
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
        <section aria-labelledby="lessons">
          <h2 id="lessons">${t('start.lessons')}</h2>
          ${LESSONS.map((lesson) => this.renderLesson(lesson))}
        </section>
        <section aria-labelledby="drafts">
          <h2 id="drafts">${t('start.drafts')}</h2>
          ${
            this.drafts.length === 0
              ? html`<p>${t('start.noDrafts')}</p>`
              : html`<ul class="drafts">
                  ${this.drafts.map((draft) => this.renderDraft(draft))}
                </ul>`
          }
          <p class="note">${t('start.draftsNote')}</p>
        </section>
        <section class="try" aria-labelledby="try">
          <h2 id="try">${t('start.try')}</h2>
          <p>${t('start.tryText')}</p>
          <heron-pid-step
            .config=${DEMO.config}
            .locked=${DEMO.locked}
            .ranges=${DEMO.ranges}
          ></heron-pid-step>
        </section>
      </main>
    </div>`;
  }

  private renderLesson(lesson: Lesson) {
    const questions = lesson.pages.flatMap((p) => p.blocks).filter((b) => b.type === 'quiz').length;
    const file = (target: Target) => {
      const address = `preview-${target}.html?lesson=${lesson.id}`;
      const names = { title: lesson.title, kind: t(`start.${target}`) };
      return html`<li>
        <span>${t(`start.${target}`)}</span>
        <a class="button" href=${address} aria-label=${t('start.openNamed', names)}
          >${t('start.open')}</a
        >
        <button
          type="button"
          aria-label=${t('start.downloadNamed', names)}
          @click=${() => this.download(lesson, target)}
        >
          ${t('start.download')}
        </button>
      </li>`;
    };
    return html`<article>
      <div>
        <h3>${lesson.title}</h3>
        <p>
          ${t('start.facts', {
            pages: lessonFor(lesson, 'training').pages.length,
            slides: slidesOf(lessonFor(lesson, 'presentation')).length,
            questions,
          })}
        </p>
        <button type="button" @click=${() => this.edit(lesson)}>${t('start.edit')}</button>
      </div>
      <ul>
        ${TARGETS.map(file)}
      </ul>
    </article>`;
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
