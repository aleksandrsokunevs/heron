import { MODEL_IDS, MODELS, type ModelId } from '@heron/models';
import { checkModelFile, type ModelCheck } from '@heron/models/custom';
import type { ModelFile } from '@heron/models/custom/format';
import { EXAMPLE_MODEL, jsonFromAnswer, modelPrompt } from '@heron/models/custom/prompt';
import '@heron/models/custom/element';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import {
  addModel,
  loadModels,
  problemOf,
  removeModel,
  replaceModel,
  saveModelChoice,
  sendFeedback,
  shareModel,
  type ModelChoice,
  type ModelLibrary,
  type StoredModel,
} from '../api.ts';
import { saveJson } from '../download.ts';
import '../bar/bar.ts';
import { t } from '../messages.ts';
import { plain } from '../plain.ts';

/** The address of the editor for a model that is not saved yet. */
const NEW = 'jauns';
/** Above this many own and shared models the lists get a search field. */
const SEARCH_FROM = 9;

const BUILT_IN = MODEL_IDS.filter((id) => id !== 'custom');
const AREAS = ['control', 'pneumatics', 'electronics', 'mechanics', 'common'] as const;

type Editing = { id: string | null; text: string };
type Parsed = { value: unknown; check: ModelCheck | null; error: string };

const fileOf = (model: StoredModel) => model.file as ModelFile;
const pretty = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** The library of models: which ones the editor offers, own models, shared ones and requests. */
export class HeronModels extends LitElement {
  static override properties = {
    library: { state: true },
    editing: { state: true },
    wish: { state: true },
    prompt: { state: true },
    answer: { state: true },
    requesting: { state: true },
    request: { state: true },
    message: { state: true },
    notice: { state: true },
    query: { state: true },
  };

  declare private library: ModelLibrary | null;
  declare private editing: Editing | null;
  declare private wish: string;
  declare private prompt: string;
  declare private answer: string;
  declare private requesting: boolean;
  declare private request: { what: string; params: string; why: string; sent: boolean };
  declare private message: string;
  declare private notice: string;
  declare private query: string;
  private parsed: { text: string; result: Parsed } | null = null;

  constructor() {
    super();
    this.library = null;
    this.editing = null;
    this.wish = '';
    this.prompt = '';
    this.answer = '';
    this.requesting = false;
    this.request = { what: '', params: '', why: '', sent: false };
    this.message = '';
    this.notice = '';
    this.query = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('hashchange', this.follow);
    void this.attempt(async () => {
      this.library = await loadModels();
      this.follow();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('hashchange', this.follow);
  }

  /** The address says which model is open: `#jauns`, `#{id}` or none for the lists. */
  private readonly follow = (): void => {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (!hash) {
      this.editing = null;
      return;
    }
    if (hash === NEW) {
      if (this.editing?.id !== null) this.startNew();
      return;
    }
    if (this.editing?.id === hash) return;
    const model = this.library?.models.find((m) => m.mine && m.id === hash);
    if (model) this.open(model.id, fileOf(model));
    else this.close();
  };

  /** Back to the lists, without a new entry in the history. */
  private close(): void {
    this.editing = null;
    this.notice = '';
    history.replaceState(null, '', location.pathname + location.search);
    void this.updateComplete.then(() => this.querySelector<HTMLElement>('h1')?.focus());
  }

  private address(id: string | null, replace = false): void {
    const hash = `#${encodeURIComponent(id ?? NEW)}`;
    if (location.hash === hash) return;
    if (replace) history.replaceState(null, '', hash);
    else history.pushState(null, '', hash);
  }

  private async attempt(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      this.message = '';
      return true;
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
      return false;
    }
  }

  private get choice(): ModelChoice {
    return this.library?.choice ?? { hidden: [], picked: [] };
  }

  private choose(change: (choice: ModelChoice) => ModelChoice): void {
    if (!this.library) return;
    const choice = change(this.choice);
    this.library = { ...this.library, choice };
    void this.attempt(() => saveModelChoice(choice));
  }

  private toggleBuiltIn(id: ModelId, on: boolean): void {
    this.choose(({ hidden, picked }) => ({
      hidden: on ? hidden.filter((h) => h !== id) : [...hidden, id],
      picked,
    }));
  }

  private togglePicked(id: string, on: boolean): void {
    this.choose(({ hidden, picked }) => ({
      hidden,
      picked: on ? [...picked, id] : picked.filter((p) => p !== id),
    }));
  }

  /** Parsing and checking happen once for each text. */
  private parse(text: string): Parsed {
    if (this.parsed?.text === text) return this.parsed.result;
    let result: Parsed;
    try {
      const value = JSON.parse(text) as unknown;
      result = { value, check: checkModelFile(value), error: '' };
    } catch (error) {
      result = { value: null, check: null, error: (error as Error).message };
    }
    this.parsed = { text, result };
    return result;
  }

  private open(id: string | null, file: unknown): void {
    this.address(id);
    this.editing = { id, text: pretty(file) };
    this.prompt = '';
    this.answer = '';
    this.wish = '';
    this.notice = '';
    this.requesting = false;
    void this.updateComplete.then(() =>
      this.querySelector<HTMLElement>('.model-editor h1')?.focus(),
    );
  }

  private startNew(): void {
    this.open(null, { ...EXAMPLE_MODEL, id: 'jauns-modelis', title: t('models.editingNew') });
  }

  private readonly importFile = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const text = await file.text();
    try {
      this.open(null, JSON.parse(text));
    } catch (error) {
      this.address(null);
      this.editing = { id: null, text };
      this.message = t('models.notJson', { problem: (error as Error).message });
    }
  };

  private async save(): Promise<void> {
    const { editing } = this;
    if (!editing) return;
    const { value, check } = this.parse(editing.text);
    if (!check?.ok) return;
    await this.attempt(async () => {
      const saved = editing.id ? await replaceModel(editing.id, value) : await addModel(value);
      this.library = await loadModels();
      this.editing = { id: saved.id, text: editing.text };
      this.address(saved.id, true);
      this.notice = t('models.saved');
    });
  }

  private async discard(model: StoredModel): Promise<void> {
    if (!confirm(t('models.confirmDelete', { title: fileOf(model).title }))) return;
    await this.attempt(async () => {
      await removeModel(model.id);
      this.library = await loadModels();
    });
  }

  private async share(model: StoredModel, shared: boolean): Promise<void> {
    await this.attempt(async () => {
      await shareModel(model.id, shared);
      this.library = await loadModels();
    });
  }

  private makePrompt(): void {
    const { editing } = this;
    const current = editing?.id ? this.parse(editing.text).check?.file : null;
    this.prompt = modelPrompt(this.wish, current ?? null);
    void this.updateComplete.then(() =>
      this.querySelector<HTMLTextAreaElement>('.prompt')?.select(),
    );
  }

  private async copyPrompt(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.prompt);
    } catch {
      // Without the permission the text is still selected for copying by hand.
      this.querySelector<HTMLTextAreaElement>('.prompt')?.select();
      return;
    }
    this.notice = t('models.copied');
  }

  private useAnswer(): void {
    if (!this.editing) return;
    let value: unknown;
    try {
      value = jsonFromAnswer(this.answer);
    } catch {
      this.message = t('models.noFile');
      return;
    }
    if ((value as { format?: unknown }).format !== 'heron-model') {
      this.message = t('models.badFile');
      return;
    }
    this.message = '';
    this.editing = { ...this.editing, text: pretty(value) };
    this.answer = '';
  }

  private async sendRequest(): Promise<void> {
    const { what, params, why } = this.request;
    const text = t('models.requestText', { what, params: params || '—', why: why || '—' });
    const sent = await this.attempt(() => sendFeedback({ kind: 'model', page: 'models', text }));
    if (sent) this.request = { what: '', params: '', why: '', sent: true };
  }

  private get requestDialog(): HTMLDialogElement | null {
    return this.querySelector('dialog.model-request');
  }

  private async openRequest(): Promise<void> {
    this.requesting = true;
    this.request = { ...this.request, sent: false };
    await this.updateComplete;
    this.requestDialog?.showModal();
  }

  protected override render() {
    const { library, editing } = this;
    return html`<heron-bar current="models" page="models"></heron-bar>
      <main class="people models-page">
        ${
          editing
            ? this.renderEditor(editing)
            : html`<header class="page-head">
                  <h1 tabindex="-1">${t('models.heading')}</h1>
                  <p>${t('models.intro')}</p>
                  <div class="actions">
                    <button type="button" class="primary" @click=${() => this.startNew()}>
                      ${t('models.new')}
                    </button>
                    <label class="button">
                      ${t('models.import')}
                      <input
                        type="file"
                        accept=".json,application/json"
                        @change=${this.importFile}
                      />
                    </label>
                    <button type="button" aria-haspopup="dialog" @click=${() => this.openRequest()}>
                      ${t('models.request')}
                    </button>
                  </div>
                </header>
                <p class="wrong" role="alert">${this.message}</p>
                ${library ? this.renderLists(library) : nothing}`
        }
        ${this.requesting ? this.renderRequest() : nothing}
      </main>`;
  }

  private renderLists(library: ModelLibrary) {
    const wanted = plain(this.query.trim());
    const found = (model: StoredModel) =>
      !wanted || plain(`${fileOf(model).title} ${fileOf(model).summary}`).includes(wanted);
    const all = library.models;
    const mine = all.filter((m) => m.mine);
    const others = all.filter((m) => !m.mine);
    const { picked } = library.choice;
    const list = (models: StoredModel[]) =>
      models.length === 0
        ? html`<p>${t('models.noneFound')}</p>`
        : html`<ul class="model-list">
            ${models.map((model) => this.renderStored(model, picked.includes(model.id)))}
          </ul>`;
    return html`${
        all.length >= SEARCH_FROM
          ? html`<label class="search">
              <span>${t('models.search')}</span>
              <input
                type="search"
                .value=${this.query}
                @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)}
              />
            </label>`
          : nothing
      }
      <section aria-labelledby="mine">
        <h2 id="mine">${t('models.mine')}</h2>
        <p><small>${t('models.mineNote')}</small></p>
        ${
          mine.length === 0
            ? html`<div class="empty">
                <p>${t('models.noMine')}</p>
                <button type="button" class="primary" @click=${() => this.startNew()}>
                  ${t('models.new')}
                </button>
              </div>`
            : list(mine.filter(found))
        }
      </section>
      ${
        others.length > 0
          ? html`<section aria-labelledby="shared">
              <h2 id="shared">${t('models.shared')}</h2>
              <p><small>${t('models.sharedNote')}</small></p>
              ${list(others.filter(found))}
            </section>`
          : nothing
      }
      ${this.renderBuiltIn(library.choice.hidden)}`;
  }

  private renderBuiltIn(hidden: readonly string[]) {
    return html`<section aria-labelledby="builtin">
      <h2 id="builtin">${t('models.builtin')}</h2>
      <p><small>${t('models.builtinNote')}</small></p>
      ${AREAS.map((area) => {
        const ids = BUILT_IN.filter((id) => MODELS[id].area === area);
        if (ids.length === 0) return nothing;
        return html`<h3>${t(`models.area.${area}`)}</h3>
          <ul class="model-list">
            ${ids.map(
              (id) =>
                html`<li>
                  <label class="pick">
                    <input
                      type="checkbox"
                      .checked=${live(!hidden.includes(id))}
                      aria-label=${t('models.inMenu', { title: MODELS[id].title })}
                      @change=${(e: Event) =>
                        this.toggleBuiltIn(id, (e.target as HTMLInputElement).checked)}
                    />
                    <span>
                      <strong>${MODELS[id].title}</strong>
                      <small>${t(`models.about.${id}`)}</small>
                    </span>
                  </label>
                </li>`,
            )}
          </ul>`;
      })}
    </section>`;
  }

  private renderStored(model: StoredModel, inMenu: boolean) {
    const file = fileOf(model);
    const check = checkModelFile(file);
    return html`<li data-model=${model.id}>
      <label class="pick">
        <input
          type="checkbox"
          .checked=${live(inMenu)}
          aria-label=${t('models.inMenu', { title: file.title })}
          @change=${(e: Event) => this.togglePicked(model.id, (e.target as HTMLInputElement).checked)}
        />
        <span>
          <strong>${file.title}</strong>
          <small>
            ${t(`models.area.${file.area}`)} ·
            ${check.ok ? t('models.tests', { count: check.tests }) : '✕'}
            ${model.mine ? nothing : html` · ${t('models.by', { owner: model.owner })}`}
          </small>
          <small>${file.summary}</small>
        </span>
      </label>
      <div class="row-actions">
        ${
          model.mine
            ? html`<label class="share">
                  <input
                    type="checkbox"
                    .checked=${live(model.shared)}
                    @change=${(e: Event) => this.share(model, (e.target as HTMLInputElement).checked)}
                  />
                  ${t('models.share')}
                </label>
                <button type="button" @click=${() => this.open(model.id, file)}>
                  ${t('models.edit')}
                </button>`
            : html`<button type="button" @click=${() => this.open(null, file)}>
                ${t('models.copy')}
              </button>`
        }
        <button type="button" @click=${() => saveJson(`${file.id}.heron-model.json`, file)}>
          ${t('models.download')}
        </button>
        ${
          model.mine
            ? html`<button type="button" class="danger" @click=${() => this.discard(model)}>
                ${t('models.delete')}
              </button>`
            : nothing
        }
      </div>
    </li>`;
  }

  private renderEditor(editing: Editing) {
    const { value, check, error } = this.parse(editing.text);
    const problems = check && !check.ok ? check.problems : [];
    const title = check?.file?.title ?? t('models.editingNew');
    return html`<section class="model-editor" aria-labelledby="editing">
      <a
        class="back"
        href=${location.pathname}
        @click=${(e: Event) => {
          e.preventDefault();
          this.close();
        }}
        >${t('models.back')}</a
      >
      <h1 id="editing" tabindex="-1">${title}</h1>
      <p class="wrong" role="alert">${this.message}</p>
      <div class="model-columns">
        <div>
          <label class="field">
            <span>${t('models.json')}</span>
            <textarea
              class="model-json"
              spellcheck="false"
              rows="22"
              .value=${live(editing.text)}
              @input=${(e: Event) => {
                this.editing = { ...editing, text: (e.target as HTMLTextAreaElement).value };
                this.notice = '';
              }}
            ></textarea>
            <small>${t('models.jsonHint')}</small>
          </label>
          <div class="model-check" role="status">
            ${
              error
                ? html`<p class="wrong">${t('models.notJson', { problem: error })}</p>`
                : check?.ok
                  ? html`<p class="good">${t('models.valid', { count: check.tests })}</p>`
                  : html`<p class="wrong">${t('models.problems', { count: problems.length })}</p>
                      <ul class="problems-list">
                        ${problems.map(
                          (p) => html`<li><code>${p.path.join('.')}</code> ${p.message}</li>`,
                        )}
                      </ul>`
            }
          </div>
          <div class="buttons">
            <button type="button" @click=${() => this.close()}>${t('models.cancel')}</button>
            <button
              type="button"
              ?disabled=${!check?.ok}
              @click=${() => saveJson(`${check?.file?.id ?? 'modelis'}.heron-model.json`, value)}
            >
              ${t('models.download')}
            </button>
            <button
              type="button"
              class="primary"
              ?disabled=${!check?.ok}
              @click=${() => this.save()}
            >
              ${t('models.save')}
            </button>
          </div>
          <p class="good" role="status">${this.notice}</p>
        </div>
        <div>
          <h3>${t('models.preview')}</h3>
          ${
            check?.file
              ? html`<heron-custom class="model" .config=${{ model: value }}></heron-custom>`
              : nothing
          }
        </div>
      </div>
      ${this.renderAssistant(editing)}
    </section>`;
  }

  private renderAssistant(editing: Editing) {
    return html`<details class="assistant" ?open=${editing.id === null}>
      <summary>${t('models.assistant')}</summary>
      <p><small>${t('models.assistantNote')}</small></p>
      <label class="field">
        <span>${t(editing.id ? 'models.changeWish' : 'models.wish')}</span>
        <textarea
          rows="3"
          .value=${live(this.wish)}
          @input=${(e: Event) => (this.wish = (e.target as HTMLTextAreaElement).value)}
        ></textarea>
        <small>${t('models.wishHint')}</small>
      </label>
      <button type="button" ?disabled=${!this.wish.trim()} @click=${() => this.makePrompt()}>
        ${t('models.makePrompt')}
      </button>
      ${
        this.prompt
          ? html`<label class="field">
                <span>${t('models.prompt')}</span>
                <textarea class="prompt" rows="6" readonly .value=${this.prompt}></textarea>
              </label>
              <button type="button" @click=${() => this.copyPrompt()}>
                ${t('models.copyPrompt')}
              </button>
              <label class="field">
                <span>${t('models.answer')}</span>
                <textarea
                  class="answer"
                  rows="6"
                  spellcheck="false"
                  .value=${live(this.answer)}
                  @input=${(e: Event) => (this.answer = (e.target as HTMLTextAreaElement).value)}
                ></textarea>
                <small>${t('models.answerHint')}</small>
              </label>
              <button
                type="button"
                ?disabled=${!this.answer.trim()}
                @click=${() => this.useAnswer()}
              >
                ${t('models.useAnswer')}
              </button>`
          : nothing
      }
    </details>`;
  }

  private renderRequest() {
    const { request } = this;
    const set = (field: 'what' | 'params' | 'why') => (e: Event) => {
      this.request = { ...request, [field]: (e.target as HTMLTextAreaElement).value };
    };
    return html`<dialog
      class="dialog model-request"
      aria-labelledby="request"
      @close=${() => (this.requesting = false)}
    >
      <h2 id="request">${t('models.requestHeading')}</h2>
      ${
        request.sent
          ? html`<p role="status">
              ${t('models.requestSent')} <a href="feedback.html">${t('me.list')}</a>.
            </p>`
          : html`<p><small>${t('models.requestNote')}</small></p>
              <label class="field">
                <span>${t('models.requestWhat')}</span>
                <textarea rows="4" .value=${live(request.what)} @input=${set('what')}></textarea>
              </label>
              <label class="field">
                <span>${t('models.requestParams')}</span>
                <textarea
                  rows="2"
                  .value=${live(request.params)}
                  @input=${set('params')}
                ></textarea>
              </label>
              <label class="field">
                <span>${t('models.requestWhy')}</span>
                <textarea rows="2" .value=${live(request.why)} @input=${set('why')}></textarea>
                <small>${t('models.requestWhyHint')}</small>
              </label>`
      }
      <div class="buttons">
        <button type="button" @click=${() => this.requestDialog?.close()}>
          ${t('models.cancel')}
        </button>
        ${
          request.sent
            ? nothing
            : html`<button
                type="button"
                class="primary"
                ?disabled=${!request.what.trim()}
                @click=${() => this.sendRequest()}
              >
                ${t('models.requestSend')}
              </button>`
        }
      </div>
    </dialog>`;
  }
}

customElements.define('heron-models', HeronModels);
