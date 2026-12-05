import { FEEDBACK_STATUSES, type FeedbackStatus } from '@heron/server/types';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import {
  listFeedback,
  loadMe,
  markFeedbackRead,
  problemOf,
  removeFeedback,
  replyToFeedback,
  setFeedbackStatus,
  type Feedback,
} from '../api.ts';
import '../bar/bar.ts';
import { t } from '../messages.ts';

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('lv-LV', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );

const isOpen = ({ status }: Feedback) => status === 'new' || status === 'planned';

/** "Firefox 140, Windows" out of the long line that a browser says about itself. */
export function browserName(line: string): string {
  const browser = /(Edg|OPR|Firefox|Chrome)\/(\d+)|Version\/(\d+).*Safari/.exec(line);
  const name = { Edg: 'Edge', OPR: 'Opera' }[browser?.[1] ?? ''] ?? browser?.[1] ?? 'Safari';
  const system = /Windows|Android|iPhone|iPad|Mac OS X|CrOS|Linux/.exec(line)?.[0];
  if (!browser) return system ?? '?';
  return [`${name} ${browser[2] ?? browser[3]}`, system].filter(Boolean).join(', ');
}

export class HeronFeedback extends LitElement {
  static override properties = {
    items: { state: true },
    admin: { state: true },
    all: { state: true },
    opened: { state: true },
    answers: { state: true },
    message: { state: true },
  };

  /** Null until the server has answered. */
  declare private items: Feedback[] | null;
  declare private admin: boolean;
  declare private all: boolean;
  declare private opened: string;
  /** Answers that are not sent yet, by the id of the feedback. */
  declare private answers: Record<string, string>;
  declare private message: string;

  constructor() {
    super();
    this.items = null;
    this.admin = false;
    this.all = false;
    this.opened = '';
    this.answers = {};
    this.message = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.attempt(async () => {
      this.admin = (await loadMe()).admin;
      // A person has few of them, so there is nothing to hide.
      this.all = !this.admin;
    });
  }

  private async attempt(action: () => Promise<unknown>): Promise<boolean> {
    let good = true;
    try {
      await action();
      this.message = '';
    } catch (error) {
      good = false;
      this.message = t(`problem.${problemOf(error)}`);
    }
    try {
      this.items = await listFeedback();
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
    }
    return good;
  }

  private toggle(item: Feedback): void {
    this.opened = this.opened === item.id ? '' : item.id;
    if (this.opened && item.unread) void this.attempt(() => markFeedbackRead(item.id));
  }

  private async answer({ id }: Feedback): Promise<void> {
    const text = this.answers[id]?.trim();
    if (text && (await this.attempt(() => replyToFeedback(id, text)))) {
      this.answers = { ...this.answers, [id]: '' };
    }
  }

  private discard({ id }: Feedback): void {
    if (confirm(t('feedback.confirmDelete'))) void this.attempt(() => removeFeedback(id));
  }

  protected override render() {
    const { items, admin, all } = this;
    const shown = (items ?? []).filter(
      (item) => all || isOpen(item) || item.unread || item.id === this.opened,
    );
    return html`<heron-bar
        page="feedback"
        @heron-feedback=${() => this.attempt(async () => {})}
      ></heron-bar>
      <main class="people">
        <header class="page-head">
          <h1>${t('feedback.heading')}</h1>
          ${items ? html`<p>${t(admin ? 'feedback.introAdmin' : 'feedback.intro')}</p>` : nothing}
        </header>
        <p class="wrong" role="alert">${this.message}</p>
        ${
          admin
            ? html`<label class="show">
                ${t('feedback.show')}
                <select
                  .value=${live(all ? 'all' : 'open')}
                  @change=${(e: Event) => (this.all = (e.target as HTMLSelectElement).value === 'all')}
                >
                  <option value="open">${t('feedback.open')}</option>
                  <option value="all">${t('feedback.all')}</option>
                </select>
              </label>`
            : nothing
        }
        ${
          items && items.length === 0
            ? admin
              ? html`<div class="empty"><p>${t('feedback.noneAdmin')}</p></div>`
              : html`<div class="empty">
                  <p>${t('feedback.none')}</p>
                  <button
                    type="button"
                    class="primary"
                    @click=${() => this.querySelector('heron-me')?.openFeedback()}
                  >
                    ${t('me.feedback')}
                  </button>
                </div>`
            : items && shown.length === 0
              ? html`<p>${t('feedback.noneOpen')}</p>`
              : nothing
        }
        <ul class="feedback">
          ${repeat(
            shown,
            ({ id }) => id,
            (item) => this.renderItem(item),
          )}
        </ul>
      </main>`;
  }

  private renderItem(item: Feedback) {
    const open = item.id === this.opened;
    return html`<li>
      <button
        type="button"
        class="summary"
        aria-expanded=${open ? 'true' : 'false'}
        @click=${() => this.toggle(item)}
      >
        <span class="excerpt">${item.messages[0]?.text}</span>
        <small>
          ${item.unread ? html`<strong>${t('feedback.unread')}</strong> · ` : nothing}
          ${[
            t(`feedback.${item.kind}`),
            t(`feedback.status.${item.status}`),
            ...(this.admin ? [item.mine ? t('feedback.me') : item.author] : []),
            formatDate(item.createdAt),
          ].join(' · ')}
        </small>
      </button>
      ${open ? this.renderConversation(item) : nothing}
    </li>`;
  }

  private renderConversation(item: Feedback) {
    const answer = this.answers[item.id] ?? '';
    return html`<div class="conversation">
      ${item.messages.map(
        (message) =>
          html`<article>
            <small
              >${message.mine ? t('feedback.me') : message.author || t('feedback.gone')},
              ${formatDate(message.createdAt)}</small
            >
            <p>${message.text}</p>
          </article>`,
      )}
      ${
        this.admin
          ? html`<p>
                <small
                  >${t('feedback.from', {
                    page: t(`page.${item.page}`),
                    browser: browserName(item.browser),
                  })}</small
                >
              </p>
              <label class="show">
                ${t('feedback.status')}
                <select
                  .value=${live(item.status)}
                  @change=${(e: Event) => {
                    const status = (e.target as HTMLSelectElement).value as FeedbackStatus;
                    void this.attempt(() => setFeedbackStatus(item.id, status));
                  }}
                >
                  ${FEEDBACK_STATUSES.map(
                    (status) =>
                      html`<option value=${status} ?selected=${status === item.status}>
                        ${t(`feedback.status.${status}`)}
                      </option>`,
                  )}
                </select>
              </label>`
          : nothing
      }
      <label class="field">
        <span>${t('feedback.reply')}</span>
        <textarea
          rows="3"
          maxlength="5000"
          .value=${live(answer)}
          @input=${(e: Event) =>
            (this.answers = {
              ...this.answers,
              [item.id]: (e.target as HTMLTextAreaElement).value,
            })}
        ></textarea>
      </label>
      <div class="buttons">
        <button
          type="button"
          class="primary"
          ?disabled=${!answer.trim()}
          @click=${() => this.answer(item)}
        >
          ${t('feedback.send')}
        </button>
        <button type="button" class="danger" @click=${() => this.discard(item)}>
          ${t('feedback.delete')}
        </button>
      </div>
    </div>`;
  }
}

customElements.define('heron-feedback', HeronFeedback);
