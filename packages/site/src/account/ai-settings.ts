import { THINKING_LEVELS } from '@heron/ai';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import {
  loadAiSettings,
  problemOf,
  saveAiSettings,
  type AiSettings,
  type AiSettingsView,
} from '../api.ts';
import { t } from '../messages.ts';

/** The AI of the server for everyone: only an administrator sees and changes it. */
export class HeronAiSettings extends LitElement {
  static override properties = {
    view: { state: true },
    draft: { state: true },
    message: { state: true },
    saved: { state: true },
  };

  declare private view: AiSettingsView | null;
  /** What the form shows, saved or not. */
  declare private draft: AiSettings | null;
  declare private message: string;
  declare private saved: boolean;

  constructor() {
    super();
    this.view = null;
    this.draft = null;
    this.message = '';
    this.saved = false;
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void loadAiSettings().then(
      (view) => {
        this.view = view;
        this.draft = view.settings;
      },
      (error: unknown) => (this.message = t(`problem.${problemOf(error)}`)),
    );
  }

  private change(value: Partial<AiSettings>): void {
    if (this.draft) this.draft = { ...this.draft, ...value };
    this.saved = false;
  }

  private async save(event: Event): Promise<void> {
    event.preventDefault();
    const { draft, view } = this;
    if (!draft || !view) return;
    this.message = '';
    try {
      await saveAiSettings(draft);
      this.view = { ...view, settings: draft };
      this.saved = true;
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
    }
  }

  protected override render() {
    const { view, draft } = this;
    return html`<section aria-labelledby="ai-settings">
      <h2 id="ai-settings">${t('aiSettings.heading')}</h2>
      <p class="wrong" role="alert">${this.message}</p>
      ${view && draft ? this.renderForm(view, draft) : nothing}
    </section>`;
  }

  private renderForm(view: AiSettingsView, draft: AiSettings) {
    const { defaults } = view;
    return html`<p>${t(view.key ? 'aiSettings.key' : 'aiSettings.noKey')}</p>
      <form class="ai-settings" @submit=${(e: Event) => this.save(e)}>
        <label class="field">
          <span>${t('aiSettings.model')}</span>
          <input
            type="text"
            name="model"
            required
            maxlength="100"
            pattern="[a-z0-9][a-z0-9.\\-]*"
            spellcheck="false"
            .value=${live(draft.model)}
            @input=${(e: Event) => this.change({ model: (e.target as HTMLInputElement).value.trim() })}
          />
          <small>${t('aiSettings.modelHint', { model: defaults.model })}</small>
        </label>
        <label class="field">
          <span>${t('aiSettings.thinking')}</span>
          <select
            name="thinking"
            @change=${(e: Event) =>
              this.change({
                thinking: (e.target as HTMLSelectElement).value as AiSettings['thinking'],
              })}
          >
            ${THINKING_LEVELS.map(
              (level) =>
                html`<option value=${level} ?selected=${draft.thinking === level}>
                  ${t(`aiSettings.thinking.${level}`)}
                </option>`,
            )}
          </select>
          <small>${t('aiSettings.thinkingHint')}</small>
        </label>
        <label class="field limit">
          <span>${t('aiSettings.limit')}</span>
          <input
            type="number"
            name="limit"
            required
            min="0"
            max="1000"
            .value=${live(String(draft.dailyLimit))}
            @input=${(e: Event) =>
              this.change({ dailyLimit: (e.target as HTMLInputElement).valueAsNumber })}
          />
          <small>${t('aiSettings.limitHint', { limit: defaults.dailyLimit })}</small>
        </label>
        <div class="buttons">
          <button type="submit" class="primary">${t('aiSettings.save')}</button>
          <button type="button" @click=${() => this.change(defaults)}>
            ${t('aiSettings.defaults')}
          </button>
          <span role="status">${this.saved ? t('aiSettings.saved') : ''}</span>
        </div>
      </form>`;
  }
}

customElements.define('heron-ai-settings', HeronAiSettings);
