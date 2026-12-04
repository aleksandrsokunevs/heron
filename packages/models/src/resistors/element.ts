import { html, nothing, svg } from 'lit';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator, formatSi } from '../i18n.ts';
import { resistors } from './definition.ts';
import {
  solveResistors,
  type Branch,
  type ResistorConfig,
  type ResistorResult,
} from './simulate.ts';

const t = createTranslator({
  label: 'Shēma: avots {voltage}. {parts}',
  part: '{name} = {resistance}: {voltage}, {current}, {power}.',
  total: 'Kopējā pretestība',
  current: 'Avota strāva',
  power: 'Kopējā jauda',
  voltageRatio: 'R₂ spriegums no avota',
  currentRatio: 'R₁ strāva no kopējās',
});

type Part = { name: string; resistance: number; branch: Branch };

export class HeronResistors extends ModelElement {
  protected readonly definition = resistors;
  private result!: ResistorResult;
  private frozen: ResistorResult | null = null;

  protected calculate(): void {
    this.result = solveResistors(this.values as ResistorConfig);
    this.frozen = this.compared && solveResistors(this.compared as ResistorConfig);
  }

  private metricsOf({ total, source, r1, r2 }: ResistorResult): Metric[] {
    const percent = (part: number, whole: number) => formatSi((part / whole) * 100, '%');
    const { circuit } = this.values as ResistorConfig;
    const ratio: Metric[] =
      !r2 || circuit === 'single'
        ? []
        : circuit === 'series'
          ? [
              {
                key: 'ratio',
                label: t('voltageRatio'),
                value: percent(r2.voltage, source.voltage),
              },
            ]
          : [
              {
                key: 'ratio',
                label: t('currentRatio'),
                value: percent(r1.current, source.current),
              },
            ];
    return [
      { key: 'total', label: t('total'), value: formatSi(total, 'Ω') },
      { key: 'current', label: t('current'), value: formatSi(source.current, 'A') },
      { key: 'power', label: t('power'), value: formatSi(source.power, 'W') },
      ...ratio,
    ];
  }

  protected renderView() {
    const old = this.frozen ? this.metricsOf(this.frozen) : [];
    return html`<div class="chart">${this.renderCircuit()}</div>
      ${this.renderMetrics(
        this.metricsOf(this.result).map((metric, i) => ({ ...metric, before: old[i]?.value })),
      )}`;
  }

  private renderCircuit() {
    const { circuit, voltage, r1, r2 } = this.values as ResistorConfig;
    const { result } = this;
    const { width, font } = this.size;
    const single = result.r2 === null;
    const parts: Part[] = [
      { name: single ? 'R' : 'R₁', resistance: r1, branch: result.r1 },
      ...(result.r2 ? [{ name: 'R₂', resistance: r2, branch: result.r2 }] : []),
    ];

    const height = font * 20;
    const [top, bottom] = [font * 2.2, height - font * 1.2];
    const left = font * 2;
    const middle = (top + bottom) / 2;
    const aside = Math.min(width - font * 8.5, left + font * 15);
    // Both branches with their values must also fit on a phone.
    const room = Math.min(width, font * 40);
    const first = left + Math.max(font * 2.6, room * 0.15);
    const small = width < font * 24 ? 0.85 : 1;
    const bodies =
      circuit === 'parallel'
        ? parts.map((_, i) => ({ x: first + (i * (room - first)) / parts.length, y: middle }))
        : parts.map((_, i) => ({
            x: aside,
            y: single ? middle : top + (bottom - top) * (i === 0 ? 0.27 : 0.73),
          }));
    const right = Math.max(...bodies.map((b) => b.x));
    const line = font * 0.12;
    const size = { w: font * 1.5, h: font * 4.2 };

    const label = t('label', {
      voltage: formatSi(voltage, 'V'),
      parts: parts
        .map(({ name, resistance, branch }) =>
          t('part', {
            name,
            resistance: formatSi(resistance, 'Ω'),
            voltage: formatSi(branch.voltage, 'V'),
            current: formatSi(branch.current, 'A'),
            power: formatSi(branch.power, 'W'),
          }),
        )
        .join(' '),
    });

    return html`<svg
      class="drawing"
      viewBox="0 0 ${width} ${height}"
      style="height:${height}px"
      role="img"
      aria-label=${label}
      font-size=${font}
      stroke-width=${line}
    >
      <path
        class="wire"
        d="M${left} ${top}H${right}M${left} ${bottom}H${right}M${left} ${top}V${bottom}"
      />
      ${[...new Set(bodies.map((b) => b.x))].map(
        (x) => svg`<path class="wire" d="M${x} ${top}V${bottom}" />`,
      )}
      ${
        circuit === 'parallel'
          ? svg`<circle cx=${bodies[0]?.x} cy=${top} r=${font * 0.25} fill="var(--ink)" />
              <circle cx=${bodies[0]?.x} cy=${bottom} r=${font * 0.25} fill="var(--ink)" />`
          : nothing
      }
      <circle class="body" cx=${left} cy=${middle} r=${font * 1.5} />
      <text x=${left} y=${middle - font * 0.25} dy="0.1em" text-anchor="middle">+</text>
      <text x=${left} y=${middle + font * 0.95} text-anchor="middle">−</text>
      <text class="strong" x=${left - font * 1.5} y=${top - font * 0.9}>
        U = ${formatSi(voltage, 'V')}
      </text>
      ${parts.map(({ name, resistance, branch }, i) => {
        const { x, y } = bodies[i] as { x: number; y: number };
        const text = x + size.w / 2 + font * 0.6;
        const rows = [
          ['ink', `${name} = ${formatSi(resistance, 'Ω')}`],
          ['value', formatSi(branch.voltage, 'V')],
          ['value', formatSi(branch.current, 'A')],
          ['value', formatSi(branch.power, 'W')],
        ];
        return svg`<rect class="body" x=${x - size.w / 2} y=${y - size.h / 2} width=${size.w} height=${size.h} />
          ${rows.map(
            ([kind, value], row) =>
              svg`<text class=${kind} font-size=${font * small} x=${text} y=${y + font * (row * 1.35 - 1.6)}>${value}</text>`,
          )}`;
      })}
    </svg>`;
  }
}

if (!customElements.get('heron-resistors')) {
  customElements.define('heron-resistors', HeronResistors);
}

declare global {
  interface HTMLElementTagNameMap {
    'heron-resistors': HeronResistors;
  }
}
