import type { Brand, Lesson } from '@heron/schema';
import { slidesOf, type Slide } from '@heron/schema/targets';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { ContentRenderer } from '../content.ts';
import type { Assets } from '../embed.ts';
import { t as common } from '../messages.ts';
import { Deck, type DeckState } from './deck.ts';
import { commandFor } from './keys.ts';
import { t } from './messages.ts';
import './presenter.ts';
import './slide.ts';

/** Address of the presenter window; the schema reserves this word, so no page can have it. */
const PRESENTER_HASH = '#presenter';

const storageKey = (lessonId: string) => `heron:slide:${lessonId}`;

function storedPage(lessonId: string): string {
  try {
    return localStorage.getItem(storageKey(lessonId)) ?? '';
  } catch {
    return '';
  }
}

function storePage(lessonId: string, page: string): void {
  try {
    localStorage.setItem(storageKey(lessonId), page);
  } catch {
    // Only the return to the last slide is lost.
  }
}

/** Slides for the classroom. The same file opened with `#presenter` is the teacher's window. */
export class HeronPresentation extends LitElement {
  static override properties = {
    lesson: { attribute: false },
    assets: { attribute: false },
    brand: { attribute: false },
    state: { state: true },
    overview: { state: true },
    message: { state: true },
  };

  declare lesson: Lesson | null;
  declare assets: Assets;
  declare brand: Brand | null;
  declare private state: DeckState | null;
  declare private overview: boolean;
  declare private message: string;

  private deck: Deck | undefined;
  private content = new ContentRenderer({});
  private readonly presenter = location.hash === PRESENTER_HASH;

  constructor() {
    super();
    this.lesson = null;
    this.assets = {};
    this.brand = null;
    this.state = null;
    this.overview = false;
    this.message = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.presenter) return;
    window.addEventListener('hashchange', this.onHashChange);
    window.addEventListener('keydown', this.onKeyDown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.onHashChange);
    window.removeEventListener('keydown', this.onKeyDown);
    this.deck?.close();
  }

  private slides: Slide[] = [];

  private slideIndex(id: string): number {
    return this.slides.findIndex((slide) => slide.id === id);
  }

  protected override willUpdate(changed: PropertyValues): void {
    const { lesson } = this;
    if (!changed.has('lesson') || !lesson) return;
    this.content = new ContentRenderer(this.assets);
    this.deck?.close();
    this.slides = slidesOf(lesson);
    const fromAddress = this.slideIndex(location.hash.slice(1));
    const slide = fromAddress >= 0 ? fromAddress : this.slideIndex(storedPage(lesson.id));
    const deck = new Deck({
      lessonId: lesson.id,
      slideCount: this.slides.length,
      slide: Math.max(0, slide),
      follower: this.presenter,
      onChange: () => (this.state = deck.state),
    });
    this.deck = deck;
    this.state = deck.state;
    if (this.presenter) document.title = t('presenter.title', { title: lesson.title });
  }

  protected override updated(): void {
    const slide = this.slides[this.state?.slide ?? 0];
    if (!slide || !this.lesson || this.presenter) return;
    storePage(this.lesson.id, slide.id);
    // Replaces the address, so that "back" leaves the presentation instead of turning slides.
    if (location.hash !== `#${slide.id}`) location.replace(`#${slide.id}`);
  }

  private readonly onHashChange = (): void => {
    const slide = this.slideIndex(location.hash.slice(1));
    if (slide >= 0) this.deck?.go(slide);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const command = commandFor(event);
    const { deck, state } = this;
    if (!command || !deck || !state) return;
    event.preventDefault();
    if (command === 'next') deck.go(state.slide + 1);
    else if (command === 'previous') deck.go(state.slide - 1);
    else if (command === 'black') deck.update({ black: !state.black });
    else if (command === 'overview') this.overview = !this.overview;
    else if (command === 'fullscreen') this.toggleFullscreen();
    else this.openPresenter();
  };

  private toggleFullscreen(): void {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    change.catch(() => undefined);
  }

  private openPresenter(): void {
    const address = location.href.replace(/#.*$/, '') + PRESENTER_HASH;
    const opened = window.open(address, `heron-${this.lesson?.id}`, 'width=1280,height=800');
    this.message = opened ? '' : t('show.popupBlocked');
    opened?.focus();
  }

  private print(perPage: 1 | 4): void {
    this.classList.toggle('print-4', perPage === 4);
    window.addEventListener('afterprint', () => this.classList.remove('print-4'), { once: true });
    window.print();
  }

  private choose(slide: number): void {
    this.overview = false;
    this.deck?.go(slide);
  }

  protected override render() {
    const { lesson, deck, state } = this;
    if (!lesson || !deck || !state) return html`<p class="fatal">${common('error.noLesson')}</p>`;
    if (this.presenter) {
      return html`<heron-presenter
        .lesson=${lesson}
        .brand=${this.brand}
        .content=${this.content}
        .deck=${deck}
        .state=${state}
      ></heron-presenter>`;
    }
    return html`<div class="show ${this.overview ? 'overview' : ''}">
      ${this.overview ? this.renderOverviewBar(lesson) : nothing}
      <div class="slides">
        ${repeat(
          this.slides,
          (slide) => slide.id,
          (slide, index) =>
            html`<div
              class="frame ${index === state.slide ? 'current' : ''}"
              ?inert=${!this.overview && index !== state.slide}
            >
              <heron-slide
                .page=${slide.page}
                .lesson=${lesson}
                .brand=${this.brand}
                .content=${this.content}
                .deck=${deck}
                .state=${state}
                ?inert=${this.overview}
              ></heron-slide>
              ${
                this.overview
                  ? html`<button
                      type="button"
                      class="choose"
                      aria-label=${t('slide.go', { current: index + 1, title: slide.title })}
                      aria-current=${index === state.slide ? 'true' : nothing}
                      @click=${() => this.choose(index)}
                    ></button>`
                  : nothing
              }
            </div>`,
        )}
        ${this.overview ? nothing : this.renderBar(deck, state)}
      </div>
      ${state.black ? html`<div class="black" @click=${() => deck.update({ black: false })}></div>` : nothing}
    </div>`;
  }

  private renderBar(deck: Deck, { slide }: DeckState) {
    const total = this.slides.length;
    return html`<div class="bar">
      <span class="message" role="status">${this.message}</span>
      <button
        type="button"
        data-action="previous"
        aria-label=${t('slide.previous')}
        ?disabled=${slide === 0}
        @click=${() => deck.go(slide - 1)}
      >
        ‹
      </button>
      <span
        class="count"
        role="status"
        aria-label=${t('slide.position', { current: slide + 1, total })}
        >${slide + 1} / ${total}</span
      >
      <button
        type="button"
        data-action="next"
        aria-label=${t('slide.next')}
        ?disabled=${slide === total - 1}
        @click=${() => deck.go(slide + 1)}
      >
        ›
      </button>
      <button type="button" title=${t('show.overviewHint')} @click=${() => (this.overview = true)}>
        ${t('show.overview')}
      </button>
      <button type="button" title=${t('show.presenterHint')} @click=${() => this.openPresenter()}>
        ${t('show.presenter')}
      </button>
      <button
        type="button"
        title=${t('show.fullscreenHint')}
        @click=${() => this.toggleFullscreen()}
      >
        ${t('show.fullscreen')}
      </button>
    </div>`;
  }

  private renderOverviewBar(lesson: Lesson) {
    return html`<header>
      <h1>${lesson.title}</h1>
      <button type="button" @click=${() => this.print(1)}>${t('overview.print1')}</button>
      <button type="button" @click=${() => this.print(4)}>${t('overview.print4')}</button>
      <button type="button" class="primary" @click=${() => (this.overview = false)}>
        ${t('overview.close')}
      </button>
    </header>`;
  }
}

customElements.define('heron-presentation', HeronPresentation);
