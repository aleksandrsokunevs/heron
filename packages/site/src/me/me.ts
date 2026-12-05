import { FEEDBACK_KINDS, type FeedbackKind, type FeedbackPage } from '@heron/server/types';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { loadMe, problemOf, sendFeedback, type Me } from '../api.ts';
import { t } from '../messages.ts';
import './me.css';

/** Who has signed in, and a way to say something about Heron from every page. */
export class HeronMe extends LitElement {
  static override properties = {
    page: {},
    me: { state: true },
    kind: { state: true },
    text: { state: true },
    state: { state: true },
    message: { state: true },
  };

  declare page: FeedbackPage;
  /** Null until it is known, and where there are no accounts. */
  declare private me: Me | null;
  declare private kind: FeedbackKind;
  declare private text: string;
  declare private state: 'writing' | 'sending' | 'sent';
  declare private message: string;

  constructor() {
    super();
    this.page = 'start';
    this.me = null;
    this.kind = 'bug';
    this.text = '';
    this.state = 'writing';
    this.message = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const me = await loadMe();
      this.me = me.signIn ? me : null;
    } catch {
      // The page itself says what is wrong.
    }
  }

  private get dialog(): HTMLDialogElement | null {
    return this.querySelector('dialog');
  }

  private open(): void {
    if (this.state === 'sent') this.state = 'writing';
    this.message = '';
    this.dialog?.showModal();
    this.querySelector('textarea')?.focus();
  }

  private async submit(): Promise<void> {
    if (!this.text.trim() || this.state === 'sending') return;
    this.state = 'sending';
    this.message = '';
    try {
      await sendFeedback({ kind: this.kind, text: this.text, page: this.page });
      this.text = '';
      this.state = 'sent';
      this.dispatchEvent(new CustomEvent('heron-feedback'));
    } catch (error) {
      this.state = 'writing';
      this.message = t(`problem.${problemOf(error)}`);
    }
  }

  protected override render() {
    const { me, page } = this;
    if (!me) return nothing;
    return html`<nav class="me" aria-label=${t('me.label')}>
        <button type="button" @click=${() => this.open()}>${t('me.feedback')}</button>
        ${
          me.unread > 0 && page !== 'feedback'
            ? html`<a class="unread" href="feedback.html"
                >${t('me.unread', { count: me.unread })}</a
              >`
            : page === 'start' || page === 'account'
              ? html`<a href="feedback.html">${t(me.admin ? 'me.listAdmin' : 'me.list')}</a>`
              : nothing
        }
        ${page === 'account' ? nothing : html`<a href="account.html">${me.name}</a>`}
      </nav>
      <dialog class="feedback-dialog" aria-label=${t('feedback.new')}>
        <h2>${t('feedback.new')}</h2>
        ${this.state === 'sent' ? this.renderThanks() : this.renderForm()}
      </dialog>`;
  }

  private renderThanks() {
    return html`<p role="status">
        ${t('feedback.thanks')} <a href="feedback.html">${t('me.list')}</a>.
      </p>
      <div class="buttons">
        <button type="button" @click=${() => this.dialog?.close()}>${t('feedback.close')}</button>
      </div>`;
  }

  private renderForm() {
    return html`<fieldset>
        <legend>${t('feedback.kind')}</legend>
        ${FEEDBACK_KINDS.filter((kind) => kind !== 'model').map(
          (kind) =>
            html`<label>
              <input
                type="radio"
                name="feedback-kind"
                .checked=${kind === this.kind}
                @change=${() => (this.kind = kind)}
              />
              ${t(`feedback.${kind}`)}
            </label>`,
        )}
      </fieldset>
      <label class="field">
        <span>${t('feedback.text')}</span>
        <textarea
          rows="6"
          maxlength="5000"
          placeholder=${this.kind === 'bug' ? t('feedback.bugHint') : nothing}
          .value=${live(this.text)}
          @input=${(e: Event) => (this.text = (e.target as HTMLTextAreaElement).value)}
        ></textarea>
        <small>${t('feedback.sent')}</small>
      </label>
      ${this.message ? html`<p class="wrong" role="alert">${this.message}</p>` : nothing}
      <div class="buttons">
        <button type="button" @click=${() => this.dialog?.close()}>${t('feedback.cancel')}</button>
        <button
          type="button"
          class="primary"
          ?disabled=${!this.text.trim() || this.state === 'sending'}
          @click=${() => this.submit()}
        >
          ${t('feedback.send')}
        </button>
      </div>`;
  }
}

customElements.define('heron-me', HeronMe);
