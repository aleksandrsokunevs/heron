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
import {
  measureUnit,
  packSlides,
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  SOLO,
  unitElements,
} from './slides.ts';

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
    slide: { state: true },
    slides: { state: true },
    progress: { state: true },
    message: { state: true },
  };

  declare lesson: Lesson | null;
  declare assets: Assets;
  declare private route: Route;
  declare private presenting: boolean;
  /** Slide of the current page that is shown while presenting. */
  declare private slide: number;
  /** For every page, the index of the first unit of each slide. */
  declare private slides: number[][];
  declare private progress: Progress;
  declare private message: string;

  private readonly htmlCache = new Map<string, unknown>();
  private fitObserver: ResizeObserver | undefined;

  constructor() {
    super();
    this.lesson = null;
    this.assets = {};
    this.route = { page: 0, presenter: false };
    this.presenting = false;
    this.slide = 0;
    this.slides = [];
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
    window.addEventListener('resize', this.scaleStage);
    if (typeof ResizeObserver !== 'undefined') {
      this.fitObserver = new ResizeObserver(this.fitSlide);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.scaleStage);
    this.fitObserver?.disconnect();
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
    if (route.page === this.route.page && route.presenter === this.route.presenter) return;
    if (route.presenter && !this.route.presenter) this.presenting = true;
    this.show(route, 0);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Remote clickers send PageUp and PageDown; they must work even after a slider was used.
    const clicker = this.presenting && ['PageDown', 'PageUp'].includes(event.key);
    if (!clicker && isControl(event)) return;
    if (event.key === 'p' || event.key === 'P') {
      this.togglePresenting();
    } else if (this.presenting && event.key === 'Escape') {
      this.togglePresenting();
    } else if (this.presenting && ['ArrowRight', 'PageDown'].includes(event.key)) {
      this.turnSlide(1);
    } else if (this.presenting && ['ArrowLeft', 'PageUp'].includes(event.key)) {
      this.turnSlide(-1);
    } else {
      return;
    }
    event.preventDefault();
  };

  private togglePresenting(): void {
    this.presenting = !this.presenting;
    this.slide = 0;
  }

  private show(route: Route, slide: number): void {
    this.route = route;
    this.slide = slide;
    this.markVisited();
    void this.updateComplete.then(() => {
      if (!this.presenting) window.scrollTo(0, 0);
      // Lets keyboard and screen reader users continue from the new page.
      this.currentPage?.querySelector('h2')?.focus({ preventScroll: true });
    });
  }

  private go(page: number, slide = 0): void {
    if (page < 0 || page >= this.pageIds.length) return;
    const route = { ...this.route, page };
    this.show(route, slide);
    location.hash = formatHash(route, this.pageIds);
  }

  /** Moves one slide, continuing on the neighbouring page at either end of the current one. */
  private turnSlide(step: 1 | -1): void {
    const { page } = this.route;
    const next = this.slide + step;
    if (next >= 0 && next < (this.slides[page]?.length ?? 1)) this.show(this.route, next);
    else if (step > 0) this.go(page + 1);
    else this.go(page - 1, (this.slides[page - 1]?.length ?? 1) - 1);
  }

  private get currentPage(): HTMLElement | null {
    return this.querySelector('.page:not([hidden])');
  }

  protected override updated(changed: PropertyValues): void {
    if (!this.presenting) {
      for (const blocks of this.querySelectorAll<HTMLElement>('.blocks')) blocks.style.zoom = '';
      return;
    }
    // The notes beside the slide take some of its width.
    if (changed.has('presenting') || changed.has('route')) this.scaleStage();
    if (changed.has('presenting') || changed.has('lesson')) {
      this.layoutSlides();
      // Formula fonts change the height of the text once they are loaded.
      void document.fonts?.ready.then(() => this.presenting && this.layoutSlides());
    }
    if (['presenting', 'lesson', 'route', 'slide', 'slides'].some((key) => changed.has(key))) {
      this.showSlide();
    }
  }

  private readonly scaleStage = (): void => {
    const area = this.querySelector('main');
    if (!area || !this.presenting) return;
    const scale = Math.min(area.clientWidth / SLIDE_WIDTH, area.clientHeight / SLIDE_HEIGHT);
    this.style.setProperty('--scale', String(scale));
  };

  /** Measures every page at slide size and decides where each slide starts. */
  private layoutSlides(): void {
    const stage = this.querySelector('.stage');
    if (!stage) return;
    stage.classList.add('measuring');
    for (const hidden of stage.querySelectorAll('[data-off]')) hidden.removeAttribute('data-off');
    const slides = [...stage.querySelectorAll<HTMLElement>('.page')].map((page) => {
      const blocks = page.querySelector('.blocks') as HTMLElement;
      blocks.style.zoom = '';
      const units = unitElements(blocks).map(measureUnit);
      const starts = packSlides(units, page.clientHeight - blocks.offsetTop);
      return starts.length > 0 ? starts : [0];
    });
    stage.classList.remove('measuring');
    if (JSON.stringify(slides) !== JSON.stringify(this.slides)) this.slides = slides;
    this.showSlide();
  }

  private showSlide(): void {
    const blocks = this.currentPage?.querySelector<HTMLElement>('.blocks');
    if (!blocks) return;
    const starts = this.slides[this.route.page] ?? [0];
    const from = starts[this.slide] ?? 0;
    const to = starts[this.slide + 1] ?? Infinity;
    unitElements(blocks).forEach((unit, index) => {
      unit.toggleAttribute('data-off', index < from || index >= to);
    });
    for (const text of blocks.querySelectorAll('.text')) {
      text.toggleAttribute('data-off', !text.querySelector(':scope > :not([data-off])'));
    }
    // Short texts are enlarged. Models and questions are not, because their height can still grow.
    const enlarge = !blocks.querySelector(`:scope > :is(${SOLO}):not([data-off])`);
    blocks.style.zoom = enlarge ? '1.2' : '1';
    this.fitSlide();
    this.fitObserver?.disconnect();
    for (const block of blocks.children) this.fitObserver?.observe(block);
  }

  /**
   * Shrinks content that is taller than the slide, such as a question with its explanation.
   * It never grows back while the slide is open, so the layout stays still under the pointer.
   */
  private readonly fitSlide = (): void => {
    const page = this.currentPage;
    const blocks = page?.querySelector<HTMLElement>('.blocks');
    if (!page || !blocks || !this.presenting) return;
    // Bounding boxes, because offset sizes of a zoomed element are in its own zoomed pixels.
    const overflows = () =>
      blocks.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom + 0.5;
    let zoom = Number(blocks.style.zoom) || 1;
    while (overflows() && zoom > 0.5) {
      zoom = Math.max(0.5, zoom - 0.04);
      blocks.style.zoom = String(zoom);
    }
  };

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
          @click=${() => this.togglePresenting()}
        >
          ${t('mode.present')}
        </button>
      </header>
      ${this.renderSidebar(lesson)}
      <main @heron-answer=${(e: QuizAnswerEvent) => this.onAnswer(e)}>
        <div class="stage">
          ${lesson.pages.map(
            (page, index) =>
              html`<section
                class="page"
                id=${`page-${page.id}`}
                ?hidden=${index !== this.route.page}
              >
                <h2 tabindex="-1">${page.title}</h2>
                <div class="blocks">${page.blocks.map((block) => this.renderBlock(block))}</div>
              </section>`,
          )}
          ${this.presenting ? this.renderSlideBar(lesson) : this.renderPager(lesson)}
        </div>
      </main>
      ${this.presenting && this.route.presenter ? this.renderNotes(lesson) : nothing}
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

  private renderSlideBar({ meta }: Lesson) {
    const { page } = this.route;
    const counts = this.pageIds.map((_, index) => this.slides[index]?.length ?? 1);
    const before = counts.slice(0, page).reduce((sum, count) => sum + count, 0);
    const total = counts.reduce((sum, count) => sum + count, 0);
    const current = before + this.slide + 1;
    return html`<div class="slide-bar">
      <span class="rights">${meta.authors.join(', ')} · ${meta.license}</span>
      <button
        type="button"
        data-action="previous"
        aria-label=${t('slide.previous')}
        ?disabled=${current === 1}
        @click=${() => this.turnSlide(-1)}
      >
        ‹
      </button>
      <span class="count" role="status" aria-label=${t('slide.position', { current, total })}
        >${current} / ${total}</span
      >
      <button
        type="button"
        data-action="next"
        aria-label=${t('slide.next')}
        ?disabled=${current === total}
        @click=${() => this.turnSlide(1)}
      >
        ›
      </button>
      <button type="button" data-action="learn" @click=${() => this.togglePresenting()}>
        ${t('mode.learn')}
      </button>
    </div>`;
  }

  private renderNotes(lesson: Lesson) {
    const notes = lesson.pages[this.route.page]?.blocks.filter((b) => b.type === 'teacherNote');
    return html`<aside class="notes">
      <h2>${t('note.title')}</h2>
      ${
        notes?.length
          ? notes.map((note) =>
              this.cachedHtml(note.id, () => renderMarkdown(note.markdown, this.assets)),
            )
          : html`<p>${t('note.none')}</p>`
      }
    </aside>`;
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
        // While presenting, notes are beside the slide instead of on it.
        if (!this.route.presenter || this.presenting) return nothing;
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
