import { settingsOf } from '@heron/models';
import type { BlockOf, Brand, Lesson } from '@heron/schema';
import { slidesOf } from '@heron/schema/targets';
import { html, LitElement, nothing } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { ContentRenderer } from '../content.ts';
import type { Deck, DeckState } from './deck.ts';
import { commandFor } from './keys.ts';
import { t } from './messages.ts';
import './slide.ts';

export function formatTime(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const pad = (value: number) => String(value).padStart(2, '0');
  const [hours, minutes, seconds] = [
    Math.floor(total / 3600),
    Math.floor(total / 60) % 60,
    total % 60,
  ];
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** The second window, for the teacher only: notes, the next slide and the time. */
export class HeronPresenter extends LitElement {
  static override properties = {
    lesson: { attribute: false },
    brand: { attribute: false },
    content: { attribute: false },
    deck: { attribute: false },
    state: { attribute: false },
    now: { state: true },
  };

  declare lesson: Lesson;
  declare brand: Brand | null;
  declare content: ContentRenderer;
  declare deck: Deck;
  declare state: DeckState;
  declare private now: number;

  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.now = Date.now();
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
    this.timer = setInterval(() => (this.now = Date.now()), 500);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onKeyDown);
    clearInterval(this.timer);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const command = commandFor(event);
    if (command === 'next') this.deck.go(this.state.slide + 1);
    else if (command === 'previous') this.deck.go(this.state.slide - 1);
    else if (command === 'black') this.deck.update({ black: !this.state.black });
    else return;
    event.preventDefault();
  };

  private slide(index: number, inert: boolean) {
    const slide = slidesOf(this.lesson)[index];
    if (!slide) return html`<p>${t('presenter.last')}</p>`;
    return keyed(
      slide.id,
      html`<heron-slide
        .page=${slide.page}
        .lesson=${this.lesson}
        .brand=${this.brand}
        .content=${this.content}
        .deck=${this.deck}
        .state=${this.state}
        ?inert=${inert}
      ></heron-slide>`,
    );
  }

  protected override render() {
    const { deck, state, lesson } = this;
    if (!deck.connected) return html`<p class="fatal">${t('presenter.waiting')}</p>`;
    const { slide } = state;
    const slides = slidesOf(lesson);
    const total = slides.length;
    const blocks = slides[slide]?.page?.blocks ?? [];
    const notes = blocks.filter((b): b is BlockOf<'teacherNote'> => b.type === 'teacherNote');
    const locked = blocks.some((b) => b.type === 'model' && settingsOf(b).locked?.length);
    return html`<div class="desk">
      <header>
        <button
          type="button"
          data-action="previous"
          ?disabled=${slide === 0}
          @click=${() => deck.go(slide - 1)}
        >
          ‹ ${t('slide.previous')}
        </button>
        <button
          type="button"
          class="primary"
          data-action="next"
          ?disabled=${slide === total - 1}
          @click=${() => deck.go(slide + 1)}
        >
          ${t('slide.next')} ›
        </button>
        <span class="count">${t('slide.position', { current: slide + 1, total })}</span>
        <span class="timer" role="timer" aria-label=${t('presenter.time')}
          >${formatTime(this.now - state.startedAt)}</span
        >
        <button type="button" @click=${() => deck.update({ startedAt: Date.now() })}>
          ${t('presenter.restart')}
        </button>
      </header>
      <section class="now" aria-label=${t('presenter.current')}>
        ${this.slide(slide, false)}
        <div class="tools">
          <button
            type="button"
            data-action="black"
            aria-pressed=${String(state.black)}
            title=${t('presenter.blackHint')}
            @click=${() => deck.update({ black: !state.black })}
          >
            ${t('presenter.black')}
          </button>
          ${
            locked
              ? html`<button
                  type="button"
                  data-action="unlock"
                  @click=${() => deck.update({ unlocked: !state.unlocked })}
                >
                  ${state.unlocked ? t('presenter.lock') : t('presenter.unlock')}
                </button>`
              : nothing
          }
        </div>
      </section>
      <aside>
        <h3>${t('presenter.next')}</h3>
        ${this.slide(slide + 1, true)}
        <h3>${t('presenter.notes')}</h3>
        <div class="notes">
          ${
            notes.length > 0
              ? notes.map((note) => this.content.markdown(note))
              : html`<p>${t('presenter.noNotes')}</p>`
          }
        </div>
      </aside>
    </div>`;
  }
}

customElements.define('heron-presenter', HeronPresenter);
