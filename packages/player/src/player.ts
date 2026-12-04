import type { Block, Lesson } from '@heron/schema';
import '@heron/models/pid/element';
import katex from 'katex';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { Assets } from './embed.ts';
import { renderMarkdown } from './markdown.ts';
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
import { formatHash, parseHash, type Route } from './routing.ts';

const NOTHING_LOCKED: never[] = [];
const FULL_RANGES = {};

/** Keys typed into a field, or used by a slider or radio button, belong to that control. */
function isControl(event: KeyboardEvent): boolean {
  const target = event.composedPath()[0];
  return target instanceof Element && target.matches('input, textarea, select');
}

export class HeronPlayer extends LitElement {
  static override properties = {
    lesson: { attribute: false },
    assets: { attribute: false },
    route: { state: true },
    presenting: { state: true },
    progress: { state: true },
    message: { state: true },
  };

  declare lesson: Lesson | null;
  declare assets: Assets;
  declare private route: Route;
  declare private presenting: boolean;
  declare private progress: Progress;
  declare private message: string;

  private readonly htmlCache = new Map<string, unknown>();

  constructor() {
    super();
    this.lesson = null;
    this.assets = {};
    this.route = { page: 0, presenter: false };
    this.presenting = false;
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
    window.addEventListener('keydown', this.onKeyDown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private get pageIds(): string[] {
    return this.lesson?.pages.map((page) => page.id) ?? [];
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('lesson') && this.lesson) {
      this.htmlCache.clear();
      this.progress = loadProgress(this.lesson);
      this.route = parseHash(location.hash, this.pageIds) ?? { page: 0, presenter: false };
      this.presenting = this.route.presenter;
      this.markVisited();
    }
  }

  private readonly onHashChange = (): void => {
    const route = parseHash(location.hash, this.pageIds);
    if (!route) return;
    const pageChanged = route.page !== this.route.page;
    if (route.presenter && !this.route.presenter) this.presenting = true;
    this.route = route;
    this.markVisited();
    if (pageChanged) {
      void this.updateComplete.then(() => {
        window.scrollTo(0, 0);
        // Lets keyboard and screen reader users continue from the new page.
        this.querySelector<HTMLElement>('.page:not([hidden]) h2')?.focus({ preventScroll: true });
      });
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || isControl(event)) return;
    if (event.key === 'p' || event.key === 'P') {
      this.presenting = !this.presenting;
    } else if (this.presenting && event.key === 'Escape') {
      this.presenting = false;
    } else if (this.presenting && ['ArrowRight', 'PageDown'].includes(event.key)) {
      this.go(this.route.page + 1);
    } else if (this.presenting && ['ArrowLeft', 'PageUp'].includes(event.key)) {
      this.go(this.route.page - 1);
    } else {
      return;
    }
    event.preventDefault();
  };

  private go(page: number): void {
    if (page < 0 || page >= this.pageIds.length) return;
    location.hash = formatHash({ ...this.route, page }, this.pageIds);
  }

  private setProgress(progress: Progress): void {
    this.progress = progress;
    if (!saveProgress(progress)) this.message = t('progress.notSaved');
  }

  private markVisited(): void {
    const id = this.pageIds[this.route.page];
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

  /** Markdown and formulas never change after loading, so each is rendered once. */
  private cachedHtml(id: string, render: () => string): unknown {
    let result = this.htmlCache.get(id);
    if (result === undefined) {
      result = unsafeHTML(render());
      this.htmlCache.set(id, result);
    }
    return result;
  }

  protected override render() {
    const { lesson } = this;
    if (!lesson) return html`<p class="fatal">${t('error.noLesson')}</p>`;
    return html`<div class="shell ${this.presenting ? 'presenting' : 'learning'}">
      <header>
        <h1>${lesson.title}</h1>
        <button
          type="button"
          data-action="present"
          title=${t('mode.presentHint')}
          @click=${() => (this.presenting = !this.presenting)}
        >
          ${this.presenting ? t('mode.learn') : t('mode.present')}
        </button>
      </header>
      ${this.renderSidebar(lesson)}
      <main @heron-answer=${(e: QuizAnswerEvent) => this.onAnswer(e)}>
        ${lesson.pages.map(
          (page, index) =>
            html`<section class="page" id=${`page-${page.id}`} ?hidden=${index !== this.route.page}>
              <h2 tabindex="-1">${page.title}</h2>
              ${page.blocks.map((block) => this.renderBlock(block))}
            </section>`,
        )}
        ${this.renderPager(lesson)}
      </main>
      ${this.renderFooter(lesson)}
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
              <a
                href=${formatHash({ ...this.route, page: index }, this.pageIds)}
                aria-current=${index === this.route.page ? 'page' : nothing}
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
    const { page } = this.route;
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
    switch (block.type) {
      case 'text':
        return html`<div class="text">
          ${this.cachedHtml(block.id, () => renderMarkdown(block.markdown, this.assets))}
        </div>`;
      case 'formula':
        return html`<div class="formula">
          ${this.cachedHtml(block.id, () =>
            katex.renderToString(block.latex, { displayMode: true, throwOnError: false }),
          )}
        </div>`;
      case 'model':
        return html`<heron-pid-step
          .config=${block.config}
          .locked=${block.locked ?? NOTHING_LOCKED}
          .ranges=${block.ranges ?? FULL_RANGES}
        ></heron-pid-step>`;
      case 'quiz':
        return html`<heron-quiz
          .block=${block}
          .answer=${this.progress.answers[block.id] ?? null}
        ></heron-quiz>`;
      case 'teacherNote':
        if (!this.route.presenter) return nothing;
        return html`<aside class="note">
          <strong>${t('note.title')}</strong>
          ${this.cachedHtml(block.id, () => renderMarkdown(block.markdown, this.assets))}
        </aside>`;
    }
  }

  private renderFooter({ meta }: Lesson) {
    return html`<footer>
      <span>${t('meta.authors', { value: meta.authors.join(', ') })}</span>
      <span>${t('meta.rightsHolder', { value: meta.rightsHolder })}</span>
      <span>${t('meta.license', { value: meta.license })}</span>
      ${meta.origin ? html`<span>${t('meta.origin', { value: meta.origin })}</span>` : nothing}
      <span>${t('meta.madeWith')}</span>
    </footer>`;
  }
}

customElements.define('heron-player', HeronPlayer);
