import type { Block, Brand, Lesson } from '@heron/schema';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { renderLogo } from '../brand.ts';
import { ContentRenderer } from '../content.ts';
import type { Assets } from '../embed.ts';
import { renderRights } from '../rights.ts';
import { t as common } from '../messages.ts';
import { t } from './messages.ts';
import {
  emptyProgress,
  loadProgress,
  parseProgress,
  saveProgress,
  summarize,
  type Progress,
} from './progress.ts';
import './quiz.ts';
import type { QuizAnswerEvent } from './quiz.ts';

export class HeronTraining extends LitElement {
  static override properties = {
    lesson: { attribute: false },
    assets: { attribute: false },
    brand: { attribute: false },
    page: { state: true },
    progress: { state: true },
    message: { state: true },
  };

  declare lesson: Lesson | null;
  declare assets: Assets;
  declare brand: Brand | null;
  /** Index of the open page. */
  declare private page: number;
  declare private progress: Progress;
  declare private message: string;

  private content = new ContentRenderer({});

  constructor() {
    super();
    this.lesson = null;
    this.assets = {};
    this.brand = null;
    this.page = 0;
    this.progress = emptyProgress('');
    this.message = '';
  }

  /** Light DOM, so that the KaTeX stylesheet and print rules apply to the content. */
  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.onHashChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
  }

  private get pageIds(): string[] {
    return this.lesson?.pages.map((page) => page.id) ?? [];
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('lesson') && this.lesson) {
      this.content = new ContentRenderer(this.assets);
      this.progress = loadProgress(this.lesson);
      this.page = Math.max(0, this.pageFromHash());
      this.markVisited();
    }
  }

  private pageFromHash(): number {
    return this.pageIds.indexOf(location.hash.slice(1));
  }

  private readonly onHashChange = (): void => {
    const page = this.pageFromHash();
    if (page < 0 || page === this.page) return;
    this.page = page;
    this.markVisited();
    void this.updateComplete.then(() => {
      window.scrollTo(0, 0);
      // Lets keyboard and screen reader users continue from the new page. In the preview of the
      // editor the author is still in the form, so the focus stays there.
      if (!document.hasFocus()) return;
      this.querySelector<HTMLElement>('.page:not([hidden]) h2')?.focus({ preventScroll: true });
    });
  };

  private go(page: number): void {
    const id = this.pageIds[page];
    if (id !== undefined) location.hash = id;
  }

  private setProgress(progress: Progress): void {
    this.progress = progress;
    if (!saveProgress(progress)) this.message = t('progress.notSaved');
  }

  private markVisited(): void {
    const id = this.pageIds[this.page];
    if (id === undefined || this.progress.visited.includes(id)) return;
    this.setProgress({ ...this.progress, visited: [...this.progress.visited, id] });
  }

  private onAnswer({ detail }: QuizAnswerEvent): void {
    const { [detail.id]: _previous, ...others } = this.progress.answers;
    const answers = detail.choice === null ? others : { ...others, [detail.id]: detail.choice };
    this.setProgress({ ...this.progress, answers });
  }

  private exportProgress(): void {
    const file = new Blob([JSON.stringify(this.progress, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = t('progress.fileName', { lesson: this.progress.lessonId });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  private async importProgress(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.lesson) return;
    const progress = parseProgress(await file.text(), this.lesson);
    input.value = '';
    this.message = progress ? t('progress.imported') : t('progress.importFailed');
    if (progress) this.setProgress(progress);
  }

  protected override render() {
    const { lesson } = this;
    if (!lesson) return html`<p class="fatal">${common('error.noLesson')}</p>`;
    return html`<div class="shell">
      <header>
        ${renderLogo(this.brand)}
        <h1>${lesson.title}</h1>
      </header>
      ${this.renderSidebar(lesson)}
      <main @heron-answer=${(e: QuizAnswerEvent) => this.onAnswer(e)}>
        ${lesson.pages.map(
          (page, index) =>
            html`<section class="page" id=${`page-${page.id}`} ?hidden=${index !== this.page}>
              <h2 tabindex="-1">${page.title}</h2>
              ${index === 0 && lesson.goal ? this.renderGoal(lesson.goal) : nothing}
              ${page.blocks.map((block) => this.renderBlock(block))}
            </section>`,
        )}
        ${this.renderPager(lesson)}
      </main>
      <footer>${renderRights(lesson.meta)}</footer>
    </div>`;
  }

  private renderGoal(goal: string) {
    return html`<div class="goal">
      <h3>${t('goal')}</h3>
      ${goal.split('\n').map((line) => html`<p>${line}</p>`)}
    </div>`;
  }

  private renderSidebar(lesson: Lesson) {
    const { done, correct, questions } = summarize(lesson, this.progress);
    const total = lesson.pages.length;
    const doneCount = done.filter(Boolean).length;
    return html`<nav class="sidebar" aria-label=${t('nav.title')}>
      <ol>
        ${lesson.pages.map(
          (page, index) =>
            html`<li>
              <a href=${`#${page.id}`} aria-current=${index === this.page ? 'page' : nothing}
                >${page.title}${
                  done[index]
                    ? html` <span class="done" role="img" aria-label=${t('nav.done')}>✓</span>`
                    : nothing
                }</a
              >
            </li>`,
        )}
      </ol>
      <div class="progress">
        <progress
          max=${total}
          .value=${doneCount}
          aria-label=${t('progress.pages', { done: doneCount, total })}
        ></progress>
        <p>${t('progress.pages', { done: doneCount, total })}</p>
        ${
          questions > 0
            ? html`<p>${t('progress.answers', { correct, total: questions })}</p>`
            : nothing
        }
        <button type="button" data-action="export" @click=${() => this.exportProgress()}>
          ${t('progress.export')}
        </button>
        <label class="button">
          ${t('progress.import')}
          <input
            type="file"
            accept="application/json,.json"
            @change=${(e: Event) => void this.importProgress(e)}
          />
        </label>
        <p class="message" role="status">${this.message}</p>
      </div>
    </nav>`;
  }

  private renderPager(lesson: Lesson) {
    const { page } = this;
    const total = lesson.pages.length;
    return html`<div class="pager">
      <button
        type="button"
        data-action="previous"
        ?disabled=${page === 0}
        @click=${() => this.go(page - 1)}
      >
        ${t('nav.previous')}
      </button>
      <span>${t('nav.position', { page: page + 1, total })}</span>
      <button
        type="button"
        class="primary"
        data-action="next"
        ?disabled=${page === total - 1}
        @click=${() => this.go(page + 1)}
      >
        ${t('nav.next')}
      </button>
    </div>`;
  }

  private renderBlock(block: Block) {
    if (block.type !== 'quiz') return this.content.render(block);
    return html`<heron-quiz
      .block=${block}
      .answer=${this.progress.answers[block.id] ?? null}
    ></heron-quiz>`;
  }
}

customElements.define('heron-training', HeronTraining);
