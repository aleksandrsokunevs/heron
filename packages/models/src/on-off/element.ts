import { html } from 'lit';
import { extent } from '../chart.ts';
import { ModelElement } from '../element.ts';
import { createTranslator, formatNumber } from '../i18n.ts';
import { renderLegend, renderPlot } from '../plot.ts';
import { onOff } from './definition.ts';
import {
  simulateOnOff,
  type OnOffConfig,
  type OnOffMetrics,
  type OnOffSeries,
} from './simulate.ts';

const t = createTranslator({
  y: 'Temperatūra, °C',
  sp: 'Uzdevums',
  thresholds: 'Slēgšanas robežas',
  heater: 'Sildītājs ieslēgts',
  frozen: 'Iesaldētā līkne',
  time: 'Laiks t, s',
  label:
    'Grafiks: temperatūra {duration} sekundēs. Uzdevums {setpoint} °C. Sildītājs ieslēdzas {count} reizes, augstākā temperatūra {peak} °C.',
  swing: 'Temperatūras svārstības',
  range: 'Zemākā un augstākā',
  frequency: 'Slēgšanas biežums',
  perHour: '{value} reizes stundā',
  duty: 'Ieslēgts no cikla laika',
  none: 'nav ciklu',
  tooFew:
    'Regulators neslēdzas regulāri. Vai nu sildītājs nespēj sasniegt uzdevumu, vai simulācija ir par īsu trim cikliem.',
});

const inCycle = (m: OnOffMetrics, format: (m: { [K in keyof OnOffMetrics]: number }) => string) =>
  m.period === null ? t('none') : format(m as { [K in keyof OnOffMetrics]: number });

const ROWS = [
  {
    key: 'swing',
    label: t('swing'),
    format: (m: OnOffMetrics) => inCycle(m, (c) => `${formatNumber(c.high - c.low, 1)} K`),
  },
  {
    key: 'range',
    label: t('range'),
    format: (m: OnOffMetrics) =>
      inCycle(m, (c) => `${formatNumber(c.low, 1)}…${formatNumber(c.high, 1)} °C`),
  },
  {
    key: 'frequency',
    label: t('frequency'),
    format: (m: OnOffMetrics) =>
      inCycle(m, (c) => t('perHour', { value: formatNumber(3600 / c.period, 0) })),
  },
  {
    key: 'duty',
    label: t('duty'),
    format: (m: OnOffMetrics) => inCycle(m, (c) => `${formatNumber(c.duty * 100, 0)} %`),
  },
];

export class HeronOnOff extends ModelElement {
  protected readonly definition = onOff;
  private series!: OnOffSeries;
  private frozen: OnOffSeries | null = null;

  protected calculate(): void {
    this.series = simulateOnOff(this.values as OnOffConfig);
    this.frozen = this.compared && simulateOnOff(this.compared as OnOffConfig);
  }

  protected renderView() {
    const { series, frozen } = this;
    const { setpoint, hysteresis, duration } = this.values as OnOffConfig;
    const ranges = [extent(series.y), ...(frozen ? [extent(frozen.y)] : [])];
    const [upper, lower] = [setpoint + hysteresis / 2, setpoint - hysteresis / 2];
    return html`${renderLegend([
        { kind: 'y', text: t('y') },
        { kind: 'sp', text: t('sp') },
        { kind: 'level', text: t('thresholds') },
        { kind: 'u', text: t('heater') },
        ...(frozen ? [{ kind: 'frozen', text: t('frozen') } as const] : []),
      ])}
      <div class="chart">
        ${renderPlot(
          {
            label: t('label', {
              duration,
              setpoint: formatNumber(setpoint),
              count: series.on.length,
              peak: formatNumber((ranges[0] as [number, number])[1], 1),
            }),
            x: { max: duration, label: t('time') },
            y: [
              Math.min(lower, ...ranges.map((r) => r[0])),
              Math.max(upper, ...ranges.map((r) => r[1])),
            ],
            levels: [
              { kind: 'level', value: upper },
              { kind: 'level', value: lower },
              { kind: 'sp', value: setpoint },
            ],
            lines: [
              ...(frozen ? [{ kind: 'frozen', xs: frozen.t, ys: frozen.y } as const] : []),
              { kind: 'y', xs: series.t, ys: series.y },
            ],
            lane: { periods: series.on },
          },
          this.size,
        )}
      </div>
      ${this.renderMetrics(
        ROWS.map(({ key, label, format }) => ({
          key,
          label,
          value: format(series.metrics),
          before: frozen ? format(frozen.metrics) : undefined,
        })),
      )}
      ${series.metrics.period === null ? html`<p class="remark">${t('tooFew')}</p>` : ''}`;
  }
}

if (!customElements.get('heron-on-off')) customElements.define('heron-on-off', HeronOnOff);

declare global {
  interface HTMLElementTagNameMap {
    'heron-on-off': HeronOnOff;
  }
}
