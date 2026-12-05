import { FEEDBACK_KINDS, type FeedbackKind, type FeedbackPage } from '@heron/server/types';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { loadMe, problemOf, sendFeedback, signOut, type Me } from '../api.ts';
import { t } from '../messages.ts';
import { moveFocus } from '../menu-keys.ts';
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
    menu: { state: true },
  };

  declare page: FeedbackPage;
  /** Null until it is known, and where there are no accounts. */
  declare private me: Me | null;
  declare private kind: FeedbackKind;
  declare private text: string;
  declare private state: 'writing' | 'sending' | 'sent';
  declare private message: string;
  declare private menu: boolean;

  constructor() {
    super();
    this.page = 'start';
    this.me = null;
    this.kind = 'bug';
    this.text = '';
    this.state = 'writing';
    this.message = '';
    this.menu = false;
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

  /** Opens the dialog "Ieteikt uzlabojumu". */
  openFeedback(): void {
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

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('pointerdown', this.outside);
  }

  /** A click anywhere else closes the menu. */
  private readonly outside = (event: Event) => {
    if (!this.querySelector('.account')?.contains(event.target as Node)) this.toggle(false);
  };

  private toggle(open: boolean, focus: 'first' | 'button' | null = null): void {
    this.menu = open;
    if (open) document.addEventListener('pointerdown', this.outside);
    else document.removeEventListener('pointerdown', this.outside);
    void this.updateComplete.then(() => {
      if (focus === 'first') this.items()[0]?.focus();
      if (focus === 'button') this.querySelector<HTMLElement>('.account > button')?.focus();
    });
  }

  private items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('.account-menu :is(a, button)')];
  }

  /** Arrows, Home and End move in the open menu, Escape closes it and returns to the button. */
  private readonly keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.menu) {
      event.preventDefault();
      this.toggle(false, 'button');
      return;
    }
    if (!this.menu) {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      this.toggle(true, 'first');
      return;
    }
    moveFocus(event, this.items());
  };

  /** Leaving the menu with Tab closes it, as a click elsewhere does. */
  private readonly leave = (event: FocusEvent) => {
    const to = event.relatedTarget as Node | null;
    if (this.menu && to && !this.querySelector('.account')?.contains(to)) this.toggle(false);
  };

  protected override render() {
    const { me, page } = this;
    if (!me) return nothing;
    return html`<nav class="me" aria-label=${t('me.label')}>
        <button type="button" @click=${() => this.openFeedback()}>${t('me.feedback')}</button>
        <div class="account" @keydown=${this.keys} @focusout=${this.leave}>
          <button
            type="button"
            aria-expanded=${this.menu ? 'true' : 'false'}
            @click=${() => this.toggle(!this.menu)}
          >
            ${me.name}
            ${
              me.unread > 0
                ? html`<span class="count"
                    ><span aria-hidden="true">${me.unread}</span
                    ><span class="sr-only">${t('me.unread', { count: me.unread })}</span></span
                  >`
                : nothing
            }
          </button>
          ${this.menu ? this.renderMenu(me, page) : nothing}
        </div>
      </nav>
      <dialog class="dialog feedback-dialog" aria-labelledby="feedback-title">
        <h2 id="feedback-title">${t('feedback.new')}</h2>
        ${this.state === 'sent' ? this.renderThanks() : this.renderForm()}
      </dialog>`;
  }

  private renderMenu(me: Me, page: FeedbackPage) {
    const link = (href: string, here: boolean, text: unknown) =>
      html`<li>
        <a href=${href} aria-current=${here ? 'page' : 'false'}>${text}</a>
      </li>`;
    return html`<ul class="account-menu">
      ${link('account.html', page === 'account', t('me.account'))}
      ${link(
        'feedback.html',
        page === 'feedback',
        html`${t(me.admin ? 'me.listAdmin' : 'me.list')}
        ${
          me.unread > 0
            ? html`<span class="count">${t('me.new', { count: me.unread })}</span>`
            : nothing
        }`,
      )}
      ${me.admin ? link('brand.html', page === 'brand', t('me.brand')) : nothing}
      <li class="leave">
        <button type="button" @click=${() => void signOut().catch(() => {})}>
          ${t('account.leave')}
        </button>
      </li>
    </ul>`;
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

declare global {
  interface HTMLElementTagNameMap {
    'heron-me': HeronMe;
  }
}
