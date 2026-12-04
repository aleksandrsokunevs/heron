import { css, html, LitElement, nothing, svg, type PropertyValues } from 'lit';
import { extent, linearScale, linePath, niceTicks } from '../chart.ts';
import { formatNumber } from '../i18n.ts';
import {
  PID_PARAM_NAMES,
  paramLimits,
  PID_PARAMS,
  resolvePidConfig,
  type PidConfig,
  type PidConfigInput,
  type PidParam,
  type PidRanges,
} from './config.ts';
import { describePidStep } from './describe.ts';
import { PARAM_TEXT, t } from './messages.ts';
import { simulatePidStep, type Metrics, type PidSeries } from './simulate.ts';

const OPEN_LOOP_PARAMS: readonly PidParam[] = [
  'plantGain',
  'tau',
  'deadTime',
  'setpoint',
  'duration',
];

/** Everything a person can change in the model; enough to show the same state elsewhere. */
export type PidView = { values: PidConfig; compared: PidConfig | null; showOutput: boolean };
export type PidViewEvent = CustomEvent<PidView>;

type MetricRow = { key: string; label: string; format: (m: Metrics) => string };

const seconds = (value: number) => `${formatNumber(value)} s`;
const ifSettled = (m: Metrics, value: number) =>
  m.settlingTime2pct === null ? t('metrics.tooShort') : formatNumber(value, 3);

const METRIC_ROWS: Record<'overshoot' | 'rise' | 'settling' | 'error' | 'final', MetricRow> = {
  overshoot: {
    key: 'overshoot',
    label: t('metrics.overshoot'),
    format: (m) => `${formatNumber(m.overshootPct, 1)} %`,
  },
  rise: {
    key: 'rise',
    label: t('metrics.rise'),
    format: (m) => (m.riseTime10_90 === null ? t('metrics.notReached') : seconds(m.riseTime10_90)),
  },
  settling: {
    key: 'settling',
    label: t('metrics.settling'),
    format: (m) =>
      m.settlingTime2pct === null ? t('metrics.notSettled') : seconds(m.settlingTime2pct),
  },
  error: {
    key: 'error',
    label: t('metrics.error'),
    format: (m) => ifSettled(m, m.steadyStateError),
  },
  final: {
    key: 'final',
    label: t('metrics.final'),
    format: (m) => ifSettled(m, m.finalValue),
  },
};

export class HeronPidStep extends LitElement {
  static override properties = {
    config: { type: Object },
    locked: { type: Array },
    ranges: { type: Object },
    view: { attribute: false },
    current: { state: true },
    compared: { state: true },
    showOutput: { state: true },
    size: { state: true },
  };

  /** Values from the lesson; "reset" returns to them. */
  declare config: PidConfigInput;
  /** Parameters the learner cannot change. */
  declare locked: readonly PidParam[];
  /** Narrower slider limits from the lesson. */
  declare ranges: PidRanges;
  /** State to show, for example from another window. Changes are reported by `heron-model-change`. */
  declare view: PidView | null;
  declare private current: PidConfig;
  declare private compared: PidConfig | null;
  declare private showOutput: boolean;
  /** Rendered chart width and font size, px. */
  declare private size: { width: number; font: number };

  private series: PidSeries = simulatePidStep(resolvePidConfig());
  private frozen: PidSeries | null = null;
  private observer: ResizeObserver | undefined;

  constructor() {
    super();
    this.config = {};
    this.locked = [];
    this.ranges = {};
    this.current = resolvePidConfig();
    this.view = null;
    this.compared = null;
    this.showOutput = false;
    this.size = { width: 640, font: 16 };
  }

  describe(): string {
    return describePidStep();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer?.disconnect();
  }

  private measure(): void {
    const width = this.renderRoot.querySelector('.chart')?.clientWidth ?? 0;
    const font = Number.parseFloat(getComputedStyle(this).fontSize) || 16;
    if (width > 0 && (width !== this.size.width || font !== this.size.font)) {
      this.size = { width, font };
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('config')) {
      this.current = resolvePidConfig(this.config);
      this.compared = null;
    }
    if (changed.has('view') && this.view) {
      this.current = this.view.values;
      this.compared = this.view.compared;
      this.showOutput = this.view.showOutput;
    }
    if (changed.has('current')) this.series = simulatePidStep(this.current);
    if (changed.has('compared')) this.frozen = this.compared && simulatePidStep(this.compared);
  }

  /** Applies a change made by the person and reports it. */
  private change(change: Partial<PidView>): void {
    const {
      values = this.current,
      compared = this.compared,
      showOutput = this.showOutput,
    } = change;
    this.current = values;
    this.compared = compared;
    this.showOutput = showOutput;
    const detail: PidView = { values, compared, showOutput };
    this.dispatchEvent(
      new CustomEvent('heron-model-change', { detail, bubbles: true, composed: true }),
    );
  }

  private setParam(name: PidParam, value: number): void {
    if (this.locked.includes(name) || !Number.isFinite(value)) return;
    const { min, max } = paramLimits(name, this.ranges);
    const next = { ...this.current, [name]: Math.min(max, Math.max(min, value)) };
    if (next.uMin < next.uMax) this.change({ values: next });
  }

  private onSlider(name: PidParam, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setParam(name, input.valueAsNumber);
    input.value = String(this.current[name]);
  }

  /** While typing, only complete in-range values are applied, so the text is never rewritten. */
  private onNumberInput(name: PidParam, event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    const { min, max } = paramLimits(name, this.ranges);
    if (value >= min && value <= max) this.setParam(name, value);
  }

  private onNumberChange(name: PidParam, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setParam(name, input.valueAsNumber);
    input.value = String(this.current[name]);
  }

  private reset(): void {
    this.change({ values: resolvePidConfig(this.config) });
  }

  private get params(): readonly PidParam[] {
    return this.current.mode === 'open' ? OPEN_LOOP_PARAMS : PID_PARAM_NAMES;
  }

  private labelFor(name: PidParam): string {
    return this.current.mode === 'open' && name === 'setpoint'
      ? t('param.input')
      : t(`param.${name}`);
  }

  private symbolFor(name: PidParam): string {
    return this.current.mode === 'open' && name === 'setpoint' ? 'u' : PARAM_TEXT[name].symbol;
  }

  protected override render() {
    const free = this.params.filter((name) => !this.locked.includes(name));
    const fixed = this.params.filter((name) => this.locked.includes(name) && name !== 'duration');
    return html`<div class="layout">
      <div class="view">
        ${this.renderLegend()}
        <div class="chart">${this.renderChart()}</div>
        ${this.renderMetrics()}
      </div>
      <div class="panel">
        <slot name="aside"></slot>
        ${
          free.length > 0
            ? html`<div class="controls" role="group" aria-label=${t('controls.group')}>
                ${free.map((name) => this.renderControl(name))}
              </div>`
            : nothing
        }
        ${
          fixed.length > 0
            ? html`<p class="fixed">
                ${t('controls.locked')}:
                ${fixed.map(
                  (name) =>
                    html`<span title=${this.labelFor(name)}
                      >${this.symbolFor(name)} = ${formatNumber(this.current[name])}
                      ${PARAM_TEXT[name].unit}</span
                    >`,
                )}
              </p>`
            : nothing
        }
        <div class="actions">
          <button type="button" data-action="reset" @click=${() => this.reset()}>
            ${t('controls.reset')}
          </button>
          <button
            type="button"
            data-action="compare"
            title=${t('controls.compareHint')}
            @click=${() => this.change({ compared: this.current })}
          >
            ${t('controls.compare')}
          </button>
          ${
            this.frozen
              ? html`<button
                  type="button"
                  data-action="clear"
                  @click=${() => this.change({ compared: null })}
                >
                  ${t('controls.clearCompare')}
                </button>`
              : nothing
          }
          ${
            this.current.mode === 'closed'
              ? html`<label class="toggle">
                  <input
                    type="checkbox"
                    .checked=${this.showOutput}
                    @change=${(e: Event) =>
                      this.change({ showOutput: (e.target as HTMLInputElement).checked })}
                  />
                  ${t('controls.showOutput')}
                </label>`
              : nothing
          }
        </div>
      </div>
    </div>`;
  }

  private renderControl(name: PidParam) {
    const { step } = PID_PARAMS[name];
    const { min, max } = paramLimits(name, this.ranges);
    const { unit } = PARAM_TEXT[name];
    const label = this.labelFor(name);
    const value = String(this.current[name]);
    return html`<div class="control" data-param=${name}>
      <label for=${name}>${label} <b>${this.symbolFor(name)}</b></label>
      <input
        id=${name}
        type="range"
        min=${min}
        max=${max}
        step=${step}
        .value=${value}
        aria-label=${label}
        aria-valuetext=${`${formatNumber(this.current[name])} ${unit}`.trim()}
        @input=${(e: Event) => this.onSlider(name, e)}
      />
      <span class="number">
        <input
          type="number"
          min=${min}
          max=${max}
          step=${step}
          .value=${value}
          aria-label=${t('controls.valueOf', { name: label })}
          @input=${(e: Event) => this.onNumberInput(name, e)}
          @change=${(e: Event) => this.onNumberChange(name, e)}
        />
        <span class="unit">${unit}</span>
      </span>
    </div>`;
  }

  private renderLegend() {
    const open = this.current.mode === 'open';
    const item = (kind: string, text: string) =>
      html`<li>
        <svg viewBox="0 0 28 8" aria-hidden="true"><path class=${kind} d="M0 4H28" /></svg>${text}
      </li>`;
    return html`<ul class="legend">
      ${item('y', t('chart.y'))} ${item('sp', open ? t('chart.input') : t('chart.sp'))}
      ${this.showOutput && !open ? item('u', t('chart.u')) : nothing}
      ${this.frozen ? item('frozen', t('chart.frozen')) : nothing}
    </ul>`;
  }

  private renderChart() {
    const { width, font } = this.size;
    const { series, frozen, current } = this;
    const height = Math.round(Math.max(font * 14, Math.min(width * 0.55, font * 22)));
    const withOutput = this.showOutput && current.mode === 'closed';
    const left = font * 3.2;
    const right = width - (withOutput ? font * 3.2 : font);
    const top = font * 0.8;
    const bottom = height - font * 2.9;

    const ranges = [extent(series.y), ...(frozen ? [extent(frozen.y)] : [])];
    const yTicks = niceTicks(
      Math.min(0, ...ranges.map((r) => r[0])),
      Math.max(current.setpoint * 1.05, ...ranges.map((r) => r[1])),
    );
    const x = linearScale([0, current.duration], [left, right]);
    const y = linearScale([yTicks[0] as number, yTicks.at(-1) as number], [bottom, top]);
    const xTicks = niceTicks(0, current.duration, width < font * 30 ? 4 : 8).filter(
      (value) => value <= current.duration,
    );

    const [uLow, uHigh] = extent(series.u);
    const uTicks = niceTicks(Math.min(0, uLow), Math.max(0, uHigh));
    const u = linearScale([uTicks[0] as number, uTicks.at(-1) as number], [bottom, top]);

    const label = t('chart.label', {
      duration: formatNumber(current.duration),
      setpoint: formatNumber(current.setpoint),
      end: formatNumber(series.y.at(-1) as number, 3),
      peak: formatNumber((ranges[0] as [number, number])[1], 3),
    });

    return html`<svg class="plot" viewBox="0 0 ${width} ${height}" role="img" aria-label=${label}>
      <defs>
        <clipPath id="area">
          <rect x=${left} y="0" width=${right - left} height=${bottom + 2} />
        </clipPath>
      </defs>
      ${yTicks.map(
        (value) =>
          svg`<line class="grid" x1=${left} x2=${right} y1=${y(value)} y2=${y(value)} />
            <text x=${left - font * 0.4} y=${y(value)} dy="0.32em" text-anchor="end">${formatNumber(value, 4)}</text>`,
      )}
      ${xTicks.map(
        (value) =>
          svg`<line class="grid" x1=${x(value)} x2=${x(value)} y1=${top} y2=${bottom} />
            <text x=${x(value)} y=${bottom + font * 1.1} text-anchor="middle">${formatNumber(value, 4)}</text>`,
      )}
      <text x=${(left + right) / 2} y=${height - font * 0.4} text-anchor="middle">
        ${t('chart.time')}
      </text>
      ${
        withOutput
          ? uTicks.map(
              (value) =>
                svg`<text class="u-tick" x=${right + font * 0.4} y=${u(value)} dy="0.32em">${formatNumber(value, 4)}</text>`,
            )
          : nothing
      }
      <g clip-path="url(#area)">
        ${frozen ? svg`<path class="frozen" d=${linePath(frozen.t, frozen.y, x, y)} />` : nothing}
        <path class="sp" d="M${left} ${y(current.setpoint)}H${right}" />
        ${withOutput ? svg`<path class="u" d=${linePath(series.t, series.u, x, u)} />` : nothing}
        <path class="y" d=${linePath(series.t, series.y, x, y)} />
      </g>
    </svg>`;
  }

  private renderMetrics() {
    const { overshoot, rise, settling, error, final } = METRIC_ROWS;
    const rows =
      this.current.mode === 'open' ? [final, rise, settling] : [overshoot, rise, settling, error];
    return html`<dl class="metrics" aria-label=${t('metrics.title')}>
      ${rows.map(
        ({ key, label, format }) =>
          html`<div data-metric=${key}>
            <dt>${label}</dt>
            <dd>${format(this.series.metrics)}</dd>
            ${
              this.frozen
                ? html`<dd class="before">
                    ${t('metrics.before', { value: format(this.frozen.metrics) })}
                  </dd>`
                : nothing
            }
          </div>`,
      )}
    </dl>`;
  }

  static override styles = css`
    :host {
      --y: var(--heron-series-1, #1f8a8a);
      --sp: var(--heron-series-2, #5b6573);
      --u: var(--heron-series-3, #c8893b);
      --ink: var(--heron-ink, #1f2a37);
      --muted: var(--heron-muted, #5b6573);
      --line: var(--heron-line, #d8d1c2);
      display: block;
      container-type: inline-size;
      color: var(--ink);
    }
    :host([hidden]) {
      display: none;
    }
    .view {
      min-width: 0;
    }
    /* On a projector the sliders stay next to the chart, so the effect is seen while moving them. */
    @container (min-width: 56em) {
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 19em;
        gap: 2.5em;
      }
      .layout .metrics {
        grid-template-columns: repeat(auto-fit, minmax(8em, 1fr));
        margin-bottom: 0;
      }
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25em 1.25em;
      margin: 0 0 0.5em;
      padding: 0;
      list-style: none;
      font-size: 0.9em;
    }
    .legend svg {
      width: 1.75em;
      height: 0.5em;
      margin-right: 0.4em;
      vertical-align: middle;
    }
    .plot {
      display: block;
      width: 100%;
      height: auto;
    }
    .plot text {
      fill: var(--muted);
      font-size: 0.85em;
      font-variant-numeric: tabular-nums;
    }
    /* Bronze is too light for numbers on paper. */
    .plot .u-tick {
      fill: var(--heron-series-3-text, #8a5a1e);
    }
    .grid {
      stroke: var(--line);
      stroke-width: 1;
    }
    path {
      fill: none;
      stroke-width: 0.14em;
      stroke-linejoin: round;
    }
    .y {
      stroke: var(--y);
      stroke-width: 0.18em;
    }
    .sp {
      stroke: var(--sp);
      stroke-width: 0.12em;
      stroke-dasharray: 0.5em 0.3em;
    }
    .u {
      stroke: var(--u);
      stroke-width: 0.12em;
    }
    .frozen {
      stroke: #a39a86;
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10.5em, 1fr));
      gap: 0.75em 1.25em;
      margin: 0.75em 0 1.25em;
    }
    .metrics dt {
      color: var(--muted);
      font-size: 0.85em;
    }
    .metrics dd {
      margin: 0;
      font-family: var(--font-value, inherit);
      font-size: 1.15em;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .metrics .before {
      color: var(--muted);
      font-size: 0.85em;
      font-weight: 400;
    }
    .controls {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 19em), 1fr));
      gap: 0.9em 2em;
    }
    .control {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 0.1em 0.75em;
    }
    .control label {
      grid-column: 1 / -1;
    }
    input[type='range'] {
      width: 100%;
      min-width: 0;
      height: 1.75em;
      margin: 0;
      accent-color: var(--focus, var(--y));
    }
    .number {
      display: flex;
      align-items: center;
      gap: 0.35em;
    }
    .unit {
      min-width: 1.6em;
      color: var(--muted);
    }
    input[type='number'] {
      box-sizing: border-box;
      width: 5.5em;
      padding: 0.25em 0.4em;
      border: 1px solid var(--control-line, #857d6d);
      border-radius: 4px;
      background: var(--raised, #fff);
      color: inherit;
      font: inherit;
      font-family: var(--font-value, inherit);
      font-weight: 500;
    }
    .fixed {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.9em;
      margin: 1em 0 0;
      color: var(--muted);
      font-size: 0.9em;
    }
    .fixed span {
      white-space: nowrap;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6em;
      margin-top: 1.1em;
    }
    button {
      padding: 0.4em 0.9em;
      border: 1px solid var(--control-line, #857d6d);
      border-radius: 4px;
      background: var(--raised, #fff);
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    button:hover {
      background: var(--hover, #eef2f6);
    }
    :is(button, input):focus-visible {
      outline: 3px solid var(--focus, var(--y));
      outline-offset: 2px;
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.4em;
    }
    .toggle input {
      flex: none;
      margin: 0;
      font-size: inherit;
      width: 1.1em;
      height: 1.1em;
      accent-color: var(--focus, var(--y));
    }
    @media print {
      .controls,
      .actions {
        display: none;
      }
      .plot {
        max-width: var(--heron-print-chart-width, 16cm);
      }
    }
  `;
}

if (!customElements.get('heron-pid-step')) customElements.define('heron-pid-step', HeronPidStep);

declare global {
  interface HTMLElementTagNameMap {
    'heron-pid-step': HeronPidStep;
  }
}
