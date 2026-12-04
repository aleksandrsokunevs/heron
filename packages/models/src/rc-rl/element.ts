import { html } from 'lit';
import { extent } from '../chart.ts';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator, formatNumber, formatSi, formatSignificant } from '../i18n.ts';
import { renderLegend, renderPlot } from '../plot.ts';
import { rcRl } from './definition.ts';
import { rcRlAt, simulateRcRl, type RcRlConfig, type RcRlSeries } from './simulate.ts';

const t = createTranslator({
  'voltage.rc': 'Kondensatora spriegums u, V',
  'voltage.rl': 'Spoles spriegums u, V',
  current: 'Strāva i, mA',
  source: 'Galīgā vērtība',
  frozen: 'Iesaldētā līkne',
  showCurrent: 'Rādīt strāvu i(t)',
  showVoltage: 'Rādīt spoles spriegumu u(t)',
  timeMs: 'Laiks t, ms',
  timeS: 'Laiks t, s',
  label: 'Grafiks: {curve}. Laika konstante {tau}, pēc tās vērtība ir {value}.',
  'tau.rc': 'Laika konstante τ = R·C',
  'tau.rl': 'Laika konstante τ = L/R',
  after: 'Pēc τ ({percent} %)',
  end: 'Praktiski beidzas pēc 5τ',
  maxCurrent: 'Lielākā strāva',
});

const milliseconds = (value: number) => formatSi(value / 1000, 's');

export class HeronRcRl extends ModelElement {
  protected readonly definition = rcRl;
  private series!: RcRlSeries;
  private frozen: RcRlSeries | null = null;

  protected override get secondCurve(): string {
    return t(this.values['circuit'] === 'rc' ? 'showCurrent' : 'showVoltage');
  }

  protected calculate(): void {
    this.series = simulateRcRl(this.values as RcRlConfig);
    this.frozen = this.compared && simulateRcRl(this.compared as RcRlConfig);
  }

  private metricsOf(cfg: RcRlConfig, { tau, maxCurrent }: RcRlSeries): Metric[] {
    const { voltage, current } = rcRlAt(cfg, tau);
    const main = cfg.circuit === 'rc' ? formatSi(voltage, 'V') : formatSi(current / 1000, 'A');
    const percent = cfg.action === 'on' ? 63 : 37;
    return [
      { key: 'tau', label: t(`tau.${cfg.circuit}`), value: milliseconds(tau) },
      { key: 'after', label: t('after', { percent }), value: main },
      { key: 'end', label: t('end'), value: milliseconds(5 * tau) },
      { key: 'current', label: t('maxCurrent'), value: formatSi(maxCurrent / 1000, 'A') },
    ];
  }

  protected renderView() {
    const { series, frozen } = this;
    const cfg = this.values as RcRlConfig;
    const before = this.compared as RcRlConfig | null;
    const [main, second] =
      cfg.circuit === 'rc' ? (['voltage', 'current'] as const) : (['current', 'voltage'] as const);
    const name = (curve: 'voltage' | 'current') =>
      curve === 'voltage' ? t(`voltage.${cfg.circuit}`) : t('current');

    // Long processes are easier to read in seconds.
    const unit = cfg.duration >= 2000 ? 1000 : 1;
    const times = (values: readonly number[]) => values.map((value) => value / unit);
    const final = cfg.action === 'off' ? 0 : cfg.circuit === 'rc' ? cfg.voltage : series.maxCurrent;
    const afterTau = rcRlAt(cfg, series.tau)[main];
    const ranges = [extent(series[main]), ...(frozen ? [extent(frozen[main])] : [])];
    const [low, high] = extent(series[second]);

    const metrics = this.metricsOf(cfg, series);
    const old = frozen && before ? this.metricsOf(before, frozen) : [];
    return html`${renderLegend([
        { kind: 'y', text: name(main) },
        { kind: 'sp', text: t('source') },
        ...(this.showOutput ? [{ kind: 'u', text: name(second) } as const] : []),
        ...(frozen ? [{ kind: 'frozen', text: t('frozen') } as const] : []),
      ])}
      <div class="chart">
        ${renderPlot(
          {
            label: t('label', {
              curve: name(main),
              tau: milliseconds(series.tau),
              value: formatSignificant(afterTau),
            }),
            x: { max: cfg.duration / unit, label: t(unit === 1 ? 'timeMs' : 'timeS') },
            y: [
              Math.min(0, ...ranges.map((r) => r[0])),
              Math.max(final, ...ranges.map((r) => r[1])),
            ],
            right: this.showOutput ? [Math.min(0, low), Math.max(0, high)] : null,
            levels: [{ kind: 'sp', value: final }],
            lines: [
              ...(frozen
                ? [{ kind: 'frozen', xs: times(frozen.t), ys: frozen[main] } as const]
                : []),
              ...(this.showOutput
                ? [{ kind: 'u', xs: times(series.t), ys: series[second], right: true } as const]
                : []),
              { kind: 'y', xs: times(series.t), ys: series[main] },
            ],
            marks: [
              {
                x: series.tau / unit,
                y: afterTau,
                text: `τ = ${formatNumber(series.tau / unit, unit === 1 ? 2 : 3)}`,
              },
            ],
          },
          this.size,
        )}
      </div>
      ${this.renderMetrics(metrics.map((m, i) => ({ ...m, before: old[i]?.value })))}`;
  }
}

if (!customElements.get('heron-rc-rl')) customElements.define('heron-rc-rl', HeronRcRl);

declare global {
  interface HTMLElementTagNameMap {
    'heron-rc-rl': HeronRcRl;
  }
}
