import { html } from 'lit';
import { extent } from '../chart.ts';
import { ModelElement, type Metric } from '../element.ts';
import { formatNumber } from '../i18n.ts';
import { renderLegend, renderPlot } from '../plot.ts';
import type { PidConfig } from './config.ts';
import { pidStep } from './definition.ts';
import { t } from './messages.ts';
import { simulatePidStep, type Metrics, type PidSeries } from './simulate.ts';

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

export class HeronPidStep extends ModelElement {
  protected readonly definition = pidStep;
  private series!: PidSeries;
  private frozen: PidSeries | null = null;

  protected override get secondCurve(): string | null {
    return this.values['mode'] === 'closed' ? t('controls.showOutput') : null;
  }

  protected calculate(): void {
    this.series = simulatePidStep(this.values as PidConfig);
    this.frozen = this.compared && simulatePidStep(this.compared as PidConfig);
  }

  protected renderView() {
    const { series, frozen } = this;
    const { mode, setpoint, duration } = this.values as PidConfig;
    const open = mode === 'open';
    const withOutput = this.showOutput && !open;
    const range = extent(series.y);
    const ranges = [range, ...(frozen ? [extent(frozen.y)] : [])];
    const [uLow, uHigh] = extent(series.u);

    const { overshoot, rise, settling, error, final } = METRIC_ROWS;
    const rows = open ? [final, rise, settling] : [overshoot, rise, settling, error];
    const metrics: Metric[] = rows.map(({ key, label, format }) => ({
      key,
      label,
      value: format(series.metrics),
      before: frozen ? format(frozen.metrics) : undefined,
    }));

    return html`${renderLegend([
        { kind: 'y', text: t('chart.y') },
        { kind: 'sp', text: open ? t('chart.input') : t('chart.sp') },
        ...(withOutput ? [{ kind: 'u', text: t('chart.u') } as const] : []),
        ...(frozen ? [{ kind: 'frozen', text: t('chart.frozen') } as const] : []),
      ])}
      <div class="chart">
        ${renderPlot(
          {
            label: t('chart.label', {
              duration: formatNumber(duration),
              setpoint: formatNumber(setpoint),
              end: formatNumber(series.y.at(-1) as number, 3),
              peak: formatNumber(range[1], 3),
            }),
            x: { max: duration, label: t('chart.time') },
            y: [
              Math.min(0, ...ranges.map((r) => r[0])),
              Math.max(setpoint * 1.05, ...ranges.map((r) => r[1])),
            ],
            right: withOutput ? [Math.min(0, uLow), Math.max(0, uHigh)] : null,
            levels: [{ kind: 'sp', value: setpoint }],
            lines: [
              ...(frozen ? [{ kind: 'frozen', xs: frozen.t, ys: frozen.y } as const] : []),
              ...(withOutput
                ? [{ kind: 'u', xs: series.t, ys: series.u, right: true } as const]
                : []),
              { kind: 'y', xs: series.t, ys: series.y },
            ],
          },
          this.size,
        )}
      </div>
      ${this.renderMetrics(metrics)}`;
  }
}

if (!customElements.get('heron-pid-step')) customElements.define('heron-pid-step', HeronPidStep);

declare global {
  interface HTMLElementTagNameMap {
    'heron-pid-step': HeronPidStep;
  }
}
