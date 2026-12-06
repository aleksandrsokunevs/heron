import { html, LitElement, nothing } from 'lit';
import {
  blockAccount,
  listAccounts,
  loadMe,
  problemOf,
  removeAccount,
  signOut,
  type Account,
  type Me,
} from '../api.ts';
import '../bar/bar.ts';
import './ai-settings.ts';
import { t } from '../messages.ts';

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('lv-LV', { dateStyle: 'medium' }).format(new Date(iso));

/** One's own account, and for an administrator also those of the others. */
export class HeronAccount extends LitElement {
  static override properties = {
    me: { state: true },
    accounts: { state: true },
    message: { state: true },
  };

  declare private me: Me | null;
  declare private accounts: Account[];
  declare private message: string;

  constructor() {
    super();
    this.me = null;
    this.accounts = [];
    this.message = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.attempt(async () => {
      this.me = await loadMe();
    });
  }

  private async attempt(action: () => Promise<unknown>): Promise<void> {
    this.message = '';
    try {
      await action();
      if (this.me?.admin) this.accounts = await listAccounts();
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
    }
  }

  private discard({ id, name, drafts }: Account): void {
    if (confirm(t('account.confirmDelete', { name, drafts }))) {
      void this.attempt(() => removeAccount(id));
    }
  }

  protected override render() {
    const { me } = this;
    return html`<heron-bar page="account"></heron-bar>
      <main class="people">
        <header class="page-head"><h1>${t('account.heading')}</h1></header>
        <p class="wrong" role="alert">${this.message}</p>
        ${
          me
            ? html`<p>
                  <strong>${me.name}</strong><br />
                  ${me.email ? html`${me.email}<br />` : nothing}
                  ${t(me.admin ? 'account.admin' : 'account.user')}
                </p>
                ${
                  me.signIn
                    ? html`<p><small>${t('account.source')}</small></p>
                        <button type="button" @click=${() => this.attempt(signOut)}>
                          ${t('account.leave')}
                        </button>`
                    : nothing
                }
                ${me.admin && me.signIn ? this.renderAccounts(me) : nothing}
                ${me.admin ? html`<heron-ai-settings></heron-ai-settings>` : nothing}`
            : nothing
        }
      </main>`;
  }

  private renderAccounts(me: Me) {
    return html`<section aria-labelledby="users">
      <h2 id="users">${t('account.users')}</h2>
      <p>${t('account.usersHint')}</p>
      <div class="table" tabindex="0" role="region" aria-labelledby="users">
        <table>
          <thead>
            <tr>
              ${(['name', 'role', 'seen', 'drafts', 'sources', 'actions'] as const).map(
                (name) => html`<th scope="col">${t(`account.${name}`)}</th>`,
              )}
            </tr>
          </thead>
          <tbody>
            ${this.accounts.map((account) => this.renderRow(account, account.id === me.id))}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  private renderRow(account: Account, own: boolean) {
    const { id, name, email, admin, blocked } = account;
    const change = blocked ? 'unblock' : 'block';
    return html`<tr>
      <td>${name}<br /><small>${email}</small></td>
      <td>${t(blocked ? 'account.blocked' : admin ? 'account.admin' : 'account.user')}</td>
      <td>${formatDate(account.seenAt)}</td>
      <td>${account.drafts}</td>
      <td>${account.sources}</td>
      <td>
        ${
          own
            ? nothing
            : html`<button
                  type="button"
                  aria-label=${t(`account.${change}Named`, { name })}
                  @click=${() => this.attempt(() => blockAccount(id, !blocked))}
                >
                  ${t(`account.${change}`)}
                </button>
                <button
                  type="button"
                  class="danger"
                  aria-label=${t('account.deleteNamed', { name })}
                  @click=${() => this.discard(account)}
                >
                  ${t('account.delete')}
                </button>`
        }
      </td>
    </tr>`;
  }
}

customElements.define('heron-account', HeronAccount);
