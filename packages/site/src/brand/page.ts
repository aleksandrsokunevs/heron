import { contrast } from '@heron/player/brand';
import { TARGETS, validateBrand, type Brand, type BrandFont } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { loadMe, problemOf } from '../api.ts';
import {
  EMPTY_BRAND,
  forgetOldBrand,
  isEmptyBrand,
  loadBrand,
  oldBrand,
  saveBrand,
} from '../brand-store.ts';
import { downloadBrand } from '../download.ts';
import { withField } from '../edit.ts';
import { LESSONS } from '../lessons.ts';
import { openLive } from '../live.ts';
import '../bar/bar.ts';
import { t } from '../messages.ts';
import { readFontFile, readLogo, type FileProblem } from './files.ts';

type FontUse = 'body' | 'heading';
type ColorUse = 'primary' | 'heading';
type FontChoice = { key: string; name: string };

const DEFAULT_COLORS: Record<ColorUse, string> = { primary: '#1f2a37', heading: '#1f2a37' };

/** Values of the font menu that are not names of fonts of the site. */
const DEFAULT = '';
const OWN = 'own';

const SAVE_DELAY = 600;

export class HeronBrand extends LitElement {
  static override properties = {
    brand: { state: true },
    fonts: { state: true },
    message: { state: true },
    allowed: { state: true },
    old: { state: true },
    saving: { state: true },
  };

  declare private brand: Brand;
  /** True once it is known that this person may change the brand. */
  declare private allowed: boolean | null;
  declare private old: Brand | null;
  declare private saving: boolean;
  declare private fonts: FontChoice[];
  declare private message: string;

  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly live = openLive((message) => {
    if (message.type === 'brand' && !this.saving) this.brand = message.brand ?? EMPTY_BRAND;
  });

  constructor() {
    super();
    this.brand = EMPTY_BRAND;
    this.fonts = [];
    this.message = '';
    this.allowed = null;
    this.old = null;
    this.saving = false;
  }

  protected override createRenderRoot() {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('pagehide', this.onLeave);
    void this.load();
    void this.loadFonts();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('pagehide', this.onLeave);
    this.live.close();
  }

  private async load(): Promise<void> {
    try {
      const [me, brand] = await Promise.all([loadMe(), loadBrand()]);
      this.brand = brand ?? EMPTY_BRAND;
      this.old = brand ? null : oldBrand();
      this.allowed = me.admin;
    } catch (error) {
      this.message = t(`problem.${problemOf(error)}`);
    }
  }

  private readonly onLeave = (): void => {
    void this.save(true);
  };

  private async loadFonts(): Promise<void> {
    try {
      this.fonts = (await (await fetch('fonts/index.json')).json()) as FontChoice[];
    } catch {
      this.message = t('brand.fontsFailed');
    }
  }

  private change(brand: Brand): void {
    this.brand = brand;
    this.message = '';
    this.saving = true;
    this.live.send({ type: 'brand', brand: isEmptyBrand(brand) ? null : brand });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), SAVE_DELAY);
  }

  private async save(leaving = false): Promise<void> {
    if (!this.saving) return;
    clearTimeout(this.timer);
    const { brand } = this;
    try {
      await saveBrand(brand, leaving);
      if (this.brand === brand) this.saving = false;
    } catch (error) {
      this.message = t('brand.notSaved', { problem: t(`problem.${problemOf(error)}`) });
    }
  }

  private useOld(brand: Brand): void {
    this.change(brand);
    this.old = null;
    forgetOldBrand();
  }

  private setColor(use: ColorUse, color: string | undefined): void {
    this.change({ ...this.brand, colors: withField(this.brand.colors, use, color) });
  }

  private setFont(use: FontUse, font: BrandFont | undefined): void {
    this.change({ ...this.brand, fonts: withField(this.brand.fonts, use, font) });
  }

  private explain(file: File, kind: 'logo' | 'font', problem: FileProblem): void {
    this.message = t(`brand.${kind}.${problem}`, { file: file.name });
  }

  /** The chosen file, and an empty input, so that the same file can be chosen again. */
  private takeFile(event: Event): File | undefined {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    return file;
  }

  private async onLogo(event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (!file) return;
    const result = await readLogo(file);
    if (result.ok) this.change({ ...this.brand, logo: result.value });
    else this.explain(file, 'logo', result.problem);
  }

  private async onFontFile(use: FontUse, event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (!file) return;
    const result = await readFontFile(file);
    if (result.ok) this.setFont(use, result.value);
    else this.explain(file, 'font', result.problem);
  }

  private async onFont(use: FontUse, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const key = select.value;
    if (key === OWN) {
      // The font changes once a file is chosen; until then the menu shows what is in use.
      this.requestUpdate();
      this.querySelector<HTMLInputElement>(`#font-file-${use}`)?.click();
      return;
    }
    if (key === DEFAULT) {
      this.setFont(use, undefined);
      return;
    }
    try {
      const response = await fetch(`fonts/${key}.json`);
      if (!response.ok) throw new Error(String(response.status));
      this.setFont(use, (await response.json()) as BrandFont);
    } catch {
      this.message = t('brand.fontsFailed');
      this.requestUpdate();
    }
  }

  private async onImport(event: Event): Promise<void> {
    const file = this.takeFile(event);
    if (!file) return;
    try {
      const result = validateBrand(JSON.parse(await file.text()));
      if (result.ok) {
        this.change(result.brand);
        return;
      }
    } catch {
      // Not JSON: the same explanation.
    }
    this.message = t('brand.importFailed', { file: file.name });
  }

  private clear(): void {
    if (confirm(t('brand.confirmClear'))) this.change(EMPTY_BRAND);
  }

  protected override render() {
    const { brand } = this;
    return html`<heron-bar page="brand"></heron-bar>
      <div class="brand-page">
        <main>
          <header class="page-head">
            <h1>${t('brand.heading')}</h1>
            <p>${t('brand.intro')}</p>
          </header>
          <p class="message" role="alert">${this.message}</p>
          ${this.allowed ? this.renderForm(brand) : nothing}
          ${this.allowed === false ? html`<p>${t('brand.onlyAdmin')}</p>` : nothing}
        </main>
        <aside aria-label=${t('preview.label')}>
          ${[...TARGETS]
            .reverse()
            .map(
              (target) =>
                html`<iframe
                  class=${target}
                  title=${t(`edit.${target}`)}
                  src=${`preview-${target}.html?lesson=${LESSONS[0]?.id}&embedded`}
                ></iframe>`,
            )}
        </aside>
      </div>`;
  }

  private renderForm(brand: Brand) {
    const empty = isEmptyBrand(brand);
    const { old } = this;
    return html`${
        old
          ? html`<div class="warning">
              <p>${t('brand.old')}</p>
              <button type="button" @click=${() => this.useOld(old)}>${t('brand.useOld')}</button>
            </div>`
          : nothing
      }
      <label class="field">
        <span>${t('brand.name')}</span>
        <input
          type="text"
          .value=${live(brand.name)}
          @input=${(e: Event) =>
            this.change({ ...brand, name: (e.target as HTMLInputElement).value })}
        />
        <small>${t('brand.nameHint')}</small>
      </label>
      ${this.renderLogo(brand)}
      ${this.renderColor('primary', t('brand.primary'), t('brand.primaryHint'))}
      ${this.renderColor('heading', t('brand.headingColor'), '')}
      ${this.renderFont('body', t('brand.bodyFont'), t('brand.systemFont'))}
      ${this.renderFont('heading', t('brand.headingFont'), t('brand.sameFont'))}
      <small>${t('brand.fontHint')}</small>

      <div class="actions">
        <button type="button" ?disabled=${empty} @click=${() => downloadBrand(brand)}>
          ${t('brand.export')}
        </button>
        <label class="button">
          ${t('brand.import')}
          <input type="file" accept=".json,application/json" @change=${this.onImport} />
        </label>
        <button type="button" ?disabled=${empty} @click=${() => this.clear()}>
          ${t('brand.clear')}
        </button>
      </div>
      <small role="status">${t(this.saving ? 'library.saving' : 'brand.storage')}</small>`;
  }

  private renderLogo(brand: Brand) {
    return html`<fieldset>
      <legend>${t('brand.logo')}</legend>
      <div class="row">
        ${brand.logo ? html`<img src=${brand.logo} alt=${brand.name} />` : nothing}
        <label class="button">
          ${t(brand.logo ? 'brand.replaceLogo' : 'brand.chooseLogo')}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            @change=${this.onLogo}
          />
        </label>
        ${
          brand.logo
            ? html`<button
                type="button"
                @click=${() => this.change(withField(brand, 'logo', undefined))}
              >
                ${t('brand.removeLogo')}
              </button>`
            : nothing
        }
      </div>
      <small>${t('brand.logoHint')}</small>
    </fieldset>`;
  }

  private renderColor(use: ColorUse, label: string, hint: string) {
    const color = this.brand.colors[use];
    const shown = color ?? DEFAULT_COLORS[use];
    return html`<fieldset>
      <legend>${label}</legend>
      <div class="row">
        <input
          type="color"
          aria-label=${label}
          .value=${live(shown)}
          @input=${(e: Event) => this.setColor(use, (e.target as HTMLInputElement).value)}
        />
        <input
          type="text"
          class="code"
          aria-label=${t('brand.code', { label })}
          maxlength="7"
          .value=${shown}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const code = `#${input.value.trim().replace(/^#/, '')}`.toLowerCase();
            if (/^#[0-9a-f]{6}$/.test(code)) this.setColor(use, code);
            input.value = this.brand.colors[use] ?? DEFAULT_COLORS[use];
          }}
        />
        ${
          color
            ? html`<button type="button" @click=${() => this.setColor(use, undefined)}>
                ${t('brand.defaultColor')}
              </button>`
            : nothing
        }
      </div>
      ${hint ? html`<small>${hint}</small>` : nothing}
      ${
        color && contrast(color, '#ffffff') < 4.5
          ? html`<p class="warning">${t('brand.lightColor')}</p>`
          : nothing
      }
    </fieldset>`;
  }

  private renderFont(use: FontUse, label: string, defaultName: string) {
    const font = this.brand.fonts[use];
    const known = this.fonts.find(({ name }) => name === font?.name)?.key;
    const current = font ? (known ?? font.name) : DEFAULT;
    return html`<label class="field">
        <span>${label}</span>
        <select .value=${live(current)} @change=${(e: Event) => this.onFont(use, e)}>
          <option value=${DEFAULT} ?selected=${!font}>${defaultName}</option>
          ${
            font && !known
              ? html`<option value=${font.name} selected disabled>${font.name}</option>`
              : nothing
          }
          ${this.fonts.map(
            ({ key, name }) =>
              html`<option value=${key} ?selected=${key === known}>${name}</option>`,
          )}
          <option value=${OWN}>${t('brand.ownFont')}</option>
        </select>
      </label>
      <input
        id=${`font-file-${use}`}
        type="file"
        hidden
        accept=".woff2,.woff,.ttf,.otf"
        aria-label=${t('brand.ownFont')}
        @change=${(e: Event) => this.onFontFile(use, e)}
      />`;
  }
}

customElements.define('heron-brand-page', HeronBrand);
