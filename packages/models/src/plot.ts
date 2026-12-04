import { html, nothing, svg } from 'lit';
import { linearScale, linePath, niceTicks } from './chart.ts';
import { formatNumber } from './i18n.ts';

/** Rendered width and font size of the model, px. */
export type Size = { width: number; font: number };

/** Colour of a line: measured value, setpoint, control signal or an earlier result. */
export type LineKind = 'y' | 'sp' | 'u' | 'frozen';

export type Plot = {
  /** What the chart shows, for those who cannot see it. */
  label: string;
  x: { max: number; label: string };
  /** Values that have to fit in. */
  y: [min: number, max: number];
  /** Axis on the right for lines with `right`. */
  right?: [min: number, max: number] | null;
  lines: { kind: LineKind; xs: readonly number[]; ys: readonly number[]; right?: boolean }[];
  /** Horizontal lines over the whole width. */
  levels?: { kind: 'sp' | 'level'; value: number }[];
  /** Points with a text beside them. */
  marks?: { x: number; y: number; text: string }[];
  /** Periods drawn as bars under the chart. */
  lane?: { periods: readonly (readonly [number, number])[] };
};

export function renderPlot(plot: Plot, { width, font }: Size) {
  const { x: time, lane, levels = [], marks = [], lines } = plot;
  const height = Math.round(Math.max(font * 14, Math.min(width * 0.55, font * 22)));
  const left = font * 3.2;
  const right = width - (plot.right ? font * 3.2 : font);
  const top = font * 0.8;
  const bottom = height - font * (lane ? 4.4 : 2.9);

  const yTicks = niceTicks(...plot.y);
  const x = linearScale([0, time.max], [left, right]);
  const y = linearScale([yTicks[0] as number, yTicks.at(-1) as number], [bottom, top]);
  const xTicks = niceTicks(0, time.max, width < font * 30 ? 4 : 8).filter((v) => v <= time.max);
  const uTicks = plot.right ? niceTicks(...plot.right) : [0, 1];
  const u = linearScale([uTicks[0] as number, uTicks.at(-1) as number], [bottom, top]);
  const laneTop = bottom + font * 0.5;
  const axis = bottom + (lane ? font * 1.5 : 0);

  return html`<svg
    class="plot"
    viewBox="0 0 ${width} ${height}"
    style="height:${height}px"
    role="img"
    aria-label=${plot.label}
  >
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
        svg`<line class="grid" x1=${x(value)} x2=${x(value)} y1=${top} y2=${axis} />
          <text x=${x(value)} y=${axis + font * 1.1} text-anchor="middle">${formatNumber(value, 4)}</text>`,
    )}
    <text x=${(left + right) / 2} y=${height - font * 0.4} text-anchor="middle">${time.label}</text>
    ${
      plot.right
        ? uTicks.map(
            (value) =>
              svg`<text class="u-tick" x=${right + font * 0.4} y=${u(value)} dy="0.32em">${formatNumber(value, 4)}</text>`,
          )
        : nothing
    }
    ${
      lane
        ? svg`<line class="grid" x1=${left} x2=${right} y1=${axis} y2=${axis} />
            <path class="lane" d=${lane.periods
              .map(([a, b]) => {
                const [from, to] = [x(a), x(b)];
                return `M${from.toFixed(1)} ${laneTop}H${Math.max(to, from + 0.5).toFixed(1)}V${axis}H${from.toFixed(1)}Z`;
              })
              .join('')} />`
        : nothing
    }
    <g clip-path="url(#area)">
      ${levels.map(({ kind, value }) => svg`<path class=${kind} d="M${left} ${y(value)}H${right}" />`)}
      ${lines.map(
        (line) =>
          svg`<path class=${line.kind} d=${linePath(line.xs, line.ys, x, line.right ? u : y)} />`,
      )}
    </g>
    ${marks
      .filter((mark) => mark.x <= time.max)
      .map((mark) => {
        const before = x(mark.x) > left + (right - left) * 0.7;
        return svg`<circle class="mark" cx=${x(mark.x)} cy=${y(mark.y)} r=${font * 0.3} />
          <text class="note" x=${x(mark.x) + font * (before ? -0.6 : 0.6)} y=${y(mark.y)} dy="1.2em"
            text-anchor=${before ? 'end' : 'start'}>${mark.text}</text>`;
      })}
  </svg>`;
}

export function renderLegend(items: { kind: LineKind | 'level'; text: string }[]) {
  return html`<ul class="legend">
    ${items.map(
      ({ kind, text }) =>
        html`<li>
          <svg viewBox="0 0 28 8" aria-hidden="true"><path class=${kind} d="M0 4H28" /></svg>${text}
        </li>`,
    )}
  </ul>`;
}
