import { html, LitElement, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { createTranslator, formatNumber } from './i18n.ts';
import {
  limitsOf,
  type Choice,
  type ModelDefinition,
  type ParamModel,
  type ParamRanges,
  type ParamSpec,
  type Values,
  type ValuesInput,
} from './params.ts';
import type { Size } from './plot.ts';
import { modelStyles } from './styles.ts';

const t = createTranslator({
  valueOf: '{name}, skaitļa ievade',
  group: 'Modeļa parametri',
  locked: 'Nemainīgie parametri',
  reset: 'Atiestatīt',
  compare: 'Salīdzināt',
  compareHint: 'Iesaldē pašreizējo rezultātu pelēkā krāsā',
  clearCompare: 'Noņemt salīdzinājumu',
  metrics: 'Rādītāji',
  before: 'iepriekš {value}',
});

/** Everything a person can change in a model; enough to show the same state elsewhere. */
export type ModelView = {
  values: Values;
  compared: Values | null;
  /** Whether the second curve is shown. */
  showOutput: boolean;
  /** What only this kind of model has, such as the progress of an animation. */
  state: unknown;
};
export type ModelViewEvent = CustomEvent<ModelView>;

export type Metric = {
  key: string;
  label: string;
  value: string;
  /** Value of the frozen result. */
  before?: string | undefined;
};

/** Sliders, comparison and shared state; a model adds what it calculates and draws. */
export abstract class ModelElement<State = null> extends LitElement {
  static override properties: PropertyDeclarations = {
    config: { type: Object },
    locked: { type: Array },
    ranges: { type: Object },
    view: { attribute: false },
    values: { state: true },
    compared: { state: true },
    showOutput: { state: true },
    state: { state: true },
    size: { state: true },
  };
  static override styles = [modelStyles];

  /** Values from the lesson; "reset" returns to them. */
  declare config: ValuesInput;
  /** Parameters the learner cannot change. */
  declare locked: readonly string[];
  /** Narrower slider limits from the lesson. */
  declare ranges: ParamRanges;
  /** State to show, for example from another window. Changes are reported by `heron-model-change`. */
  declare view: ModelView | null;
  declare protected values: Values;
  declare protected compared: Values | null;
  declare protected showOutput: boolean;
  declare protected state: State;
  declare protected size: Size;

  protected abstract readonly definition: ModelDefinition;
  /** Text of the switch for the second curve, if there is one now. */
  protected get secondCurve(): string | null {
    return null;
  }
  protected readonly comparable: boolean = true;

  /** Whether something moves by itself, so that the next frame has to be drawn. */
  protected get moving(): boolean {
    return false;
  }

  private observer: ResizeObserver | undefined;
  private frame: number | undefined;

  constructor() {
    super();
    this.config = {};
    this.locked = [];
    this.ranges = {};
    this.view = null;
    this.values = {};
    this.compared = null;
    this.showOutput = false;
    this.size = { width: 640, font: 16 };
  }

  describe(): string {
    return this.definition.describe();
  }

  /** What a fresh or reset model starts with. */
  protected initialState(): State {
    return null as State;
  }

  protected get params(): ParamModel | null {
    return this.definition.paramsOf(this.config);
  }

  /** Called before rendering when the values or the comparison have changed. */
  protected abstract calculate(): void;
  protected abstract renderView(): unknown;

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer?.disconnect();
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }

  protected override updated(): void {
    // A model on a page that is not shown has no size; it goes on when it gets one.
    if (!this.moving || this.frame !== undefined || this.clientWidth === 0) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      this.requestUpdate();
    });
  }

  private measure(): void {
    const width = this.renderRoot.querySelector('.chart')?.clientWidth ?? 0;
    const font = Number.parseFloat(getComputedStyle(this).fontSize) || 16;
    if (width > 0 && (width !== this.size.width || font !== this.size.font)) {
      this.size = { width, font };
    } else if (this.moving) this.requestUpdate();
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('config')) {
      this.values = this.params?.resolve(this.config) ?? {};
      this.compared = null;
      this.state = this.initialState();
    }
    if (changed.has('view') && this.view) {
      this.values = this.view.values;
      this.compared = this.view.compared;
      this.showOutput = this.view.showOutput;
      this.state = this.view.state as State;
    }
    if (changed.has('values') || changed.has('compared') || changed.has('config')) this.calculate();
  }

  /** Applies a change made by the person and reports it. */
  protected change(change: {
    values?: Values;
    compared?: Values | null;
    showOutput?: boolean;
    state?: State;
  }): void {
    const { values, compared, showOutput, state } = this;
    const detail = { values, compared, showOutput, state, ...change };
    this.values = detail.values;
    this.compared = detail.compared;
    this.showOutput = detail.showOutput;
    this.state = detail.state;
    this.dispatchEvent(
      new CustomEvent<ModelView>('heron-model-change', { detail, bubbles: true, composed: true }),
    );
  }

  /** Also used for choices, which are text. */
  protected setParam(name: string, value: number | string): void {
    const { params } = this;
    if (!params || this.locked.includes(name)) return;
    let next = value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return;
      const { min, max } = limitsOf(params.params[name] as ParamSpec, this.ranges[name]);
      next = Math.min(max, Math.max(min, value));
    }
    const values = { ...this.values, [name]: next };
    if (!params.conflict?.(values)) this.change({ values });
  }

  private onSlider(name: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setParam(name, input.valueAsNumber);
    input.value = String(this.values[name]);
  }

  /** While typing, only complete in-range values are applied, so the text is never rewritten. */
  private onNumberInput(name: string, event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    const { min, max } = limitsOf(this.params?.params[name] as ParamSpec, this.ranges[name]);
    if (value >= min && value <= max) this.setParam(name, value);
  }

  private onNumberChange(name: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setParam(name, input.valueAsNumber);
    input.value = String(this.values[name]);
  }

  protected reset(): void {
    this.change({
      values: this.params?.resolve(this.config) ?? {},
      state: this.initialState(),
    });
  }

  protected override render() {
    return html`<div class="layout">
      <div class="view">${this.renderView()}</div>
      <div class="panel">
        <slot name="aside"></slot>
        ${this.renderParams()} ${this.renderExtra()}
        <div class="actions">
          ${this.renderActions()}
          <button type="button" data-action="reset" @click=${() => this.reset()}>
            ${t('reset')}
          </button>
          ${this.comparable ? this.renderCompare() : nothing}
          ${
            this.secondCurve
              ? html`<label class="toggle">
                  <input
                    type="checkbox"
                    .checked=${live(this.showOutput)}
                    @change=${(e: Event) =>
                      this.change({ showOutput: (e.target as HTMLInputElement).checked })}
                  />
                  ${this.secondCurve}
                </label>`
              : nothing
          }
        </div>
      </div>
    </div>`;
  }

  /** More controls below the sliders. */
  protected renderExtra(): unknown {
    return nothing;
  }

  /** Buttons before the common ones. */
  protected renderActions(): unknown {
    return nothing;
  }

  private renderCompare() {
    return html`<button
        type="button"
        data-action="compare"
        title=${t('compareHint')}
        @click=${() => this.change({ compared: this.values })}
      >
        ${t('compare')}
      </button>
      ${
        this.compared
          ? html`<button
              type="button"
              data-action="clear"
              @click=${() => this.change({ compared: null })}
            >
              ${t('clearCompare')}
            </button>`
          : nothing
      }`;
  }

  private renderParams() {
    const { params, values, locked } = this;
    if (!params) return nothing;
    const names = params.active(values);
    const free = names.filter((name) => !locked.includes(name));
    const choices = Object.entries(params.choices).filter(([, choice]) => choice.free);
    // The length of the chart can be seen on its axis.
    const fixed = names.filter((name) => locked.includes(name) && name !== 'duration');
    return html`${choices
      .filter(([name]) => !locked.includes(name))
      .map(([name, choice]) => this.renderChoice(name, choice))}
    ${
      free.length > 0
        ? html`<div class="controls" role="group" aria-label=${t('group')}>
            ${free.map((name) => this.renderControl(name, params))}
          </div>`
        : nothing
    }
    ${
      fixed.length > 0
        ? html`<p class="fixed">
            ${t('locked')}:
            ${fixed.map((name) => {
              const { label, symbol, unit } = params.text(name, values);
              return html`<span title=${label}
                >${symbol} = ${formatNumber(values[name] as number, 4)} ${unit}</span
              >`;
            })}
          </p>`
        : nothing
    }`;
  }

  private renderChoice(name: string, { label, options }: Choice) {
    return html`<fieldset class="choice" data-param=${name}>
      <legend>${label}</legend>
      ${Object.entries(options).map(
        ([value, text]) =>
          html`<label>
            <input
              type="radio"
              name=${name}
              value=${value}
              .checked=${live(this.values[name] === value)}
              @change=${() => this.setParam(name, value)}
            />
            ${text}
          </label>`,
      )}
    </fieldset>`;
  }

  private renderControl(name: string, params: ParamModel) {
    const spec = params.params[name] as ParamSpec;
    const { min, max } = limitsOf(spec, this.ranges[name]);
    const { label, symbol, unit } = params.text(name, this.values);
    const value = this.values[name] as number;
    return html`<div class="control" data-param=${name}>
      <label for=${name}>${label} <b>${symbol}</b></label>
      <input
        id=${name}
        type="range"
        min=${min}
        max=${max}
        step=${spec.step}
        .value=${String(value)}
        aria-label=${label}
        aria-valuetext=${`${formatNumber(value, 4)} ${unit}`.trim()}
        @input=${(e: Event) => this.onSlider(name, e)}
      />
      <span class="number">
        <input
          type="number"
          min=${min}
          max=${max}
          step=${spec.step}
          .value=${String(value)}
          aria-label=${t('valueOf', { name: label })}
          @input=${(e: Event) => this.onNumberInput(name, e)}
          @change=${(e: Event) => this.onNumberChange(name, e)}
        />
        <span class="unit">${unit}</span>
      </span>
    </div>`;
  }

  protected renderMetrics(metrics: readonly Metric[]) {
    return html`<dl class="metrics" aria-label=${t('metrics')}>
      ${metrics.map(
        ({ key, label, value, before }) =>
          html`<div data-metric=${key}>
            <dt>${label}</dt>
            <dd>${value}</dd>
            ${
              before === undefined
                ? nothing
                : html`<dd class="before">${t('before', { value: before })}</dd>`
            }
          </div>`,
      )}
    </dl>`;
  }
}
