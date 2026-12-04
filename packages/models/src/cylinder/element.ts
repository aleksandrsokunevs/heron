import { html, nothing, svg } from 'lit';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator, formatNumber, formatSignificant } from '../i18n.ts';
import { cylinder, CYLINDER_PARAMS } from './definition.ts';
import { simulateCylinder, type CylinderConfig, type CylinderResult } from './simulate.ts';

const t = createTranslator({
  play: 'Kustināt',
  playHint: 'Kustība notiek reālā laikā',
  area: 'Darba laukums A',
  force: 'Spēks F = p·A',
  usable: 'Spēks pēc berzes',
  speed: 'Kustības ātrums',
  time: 'Gājiena laiks',
  stuck: 'nekustas',
  stuckHint: 'Slodze ir lielāka par cilindra spēku pēc berzes, tāpēc virzulis nekustas.',
  remark: 'Aprēķins vienmērīgai kustībai: bez ieskrējiena, caurulēm un bremzēšanas galā.',
  label: 'Cilindrs, virzuļa diametrs {piston} mm. Spēks {force} N, gājiena laiks {time}.',
  before: 'iepriekš',
});

/** When the motion began, clock time in ms, so that two windows show the same; null before it. */
type Started = number | null;

export class HeronCylinder extends ModelElement<Started> {
  protected readonly definition = cylinder;
  private result!: CylinderResult;
  private frozen: CylinderResult | null = null;

  protected calculate(): void {
    this.result = simulateCylinder(this.values as CylinderConfig);
    this.frozen = this.compared && simulateCylinder(this.compared as CylinderConfig);
  }

  /** Part of the stroke that is done, 0–1. */
  private progress({ time }: CylinderResult): number {
    if (this.state === null || time === null) return 0;
    return Math.min(1, Math.max(0, (Date.now() - this.state) / 1000 / time));
  }

  protected override get moving(): boolean {
    if (this.state === null) return false;
    return [this.result, this.frozen].some((r) => r && r.time !== null && this.progress(r) < 1);
  }

  private metricsOf(r: CylinderResult): Metric[] {
    const newtons = (value: number) => `${formatSignificant(value, value >= 1000 ? 4 : 3)} N`;
    return [
      { key: 'force', label: t('force'), value: newtons(r.force) },
      { key: 'usable', label: t('usable'), value: newtons(r.usableForce) },
      { key: 'area', label: t('area'), value: `${formatSignificant(r.area)} mm²` },
      {
        key: 'speed',
        label: t('speed'),
        value: r.time === null ? t('stuck') : `${formatSignificant(r.speed, 3)} m/s`,
      },
      {
        key: 'time',
        label: t('time'),
        value: r.time === null ? t('stuck') : `${formatSignificant(r.time, 3)} s`,
      },
    ];
  }

  private renderPlay() {
    return html`<button
      type="button"
      class="primary"
      data-action="play"
      title=${t('playHint')}
      @click=${() => this.change({ state: Date.now() })}
    >
      ▶ ${t('play')}
    </button>`;
  }

  protected renderView() {
    const { result, frozen, compared } = this;
    const { width, font } = this.size;
    const row = Math.min(font * 11, Math.max(font * 8, width * 0.28));
    const height = row * (frozen ? 2 : 1);
    const old = frozen ? this.metricsOf(frozen) : [];
    const metrics = this.metricsOf(result);
    return html`<div class="chart">
        <svg
          class="drawing"
          viewBox="0 0 ${width} ${height}"
          style="height:${height}px"
          role="img"
          aria-label=${t('label', {
            piston: formatNumber((this.values as CylinderConfig).piston),
            force: formatSignificant(result.force),
            time: result.time === null ? t('stuck') : `${formatSignificant(result.time, 3)} s`,
          })}
          font-size=${font}
          stroke-width=${font * 0.12}
        >
          ${this.renderCylinder(this.values as CylinderConfig, result, row / 2, false)}
          ${
            frozen
              ? this.renderCylinder(compared as CylinderConfig, frozen, row * 1.5, true)
              : nothing
          }
        </svg>
      </div>
      ${this.renderPlay()}
      ${this.renderMetrics(metrics.map((m, i) => ({ ...m, before: old[i]?.value })))}
      <p class="remark">${t(result.time === null ? 'stuckHint' : 'remark')}</p>`;
  }

  /** A section through the cylinder; diameters and stroke keep their proportions roughly. */
  private renderCylinder(cfg: CylinderConfig, r: CylinderResult, y: number, frozen: boolean) {
    const { width, font } = this.size;
    const bore = font * (2 + (4.5 * cfg.piston) / this.largest('piston', cfg.piston));
    const rod = Math.max(font * 0.35, (bore * cfg.rod) / cfg.piston);
    const left = font * 1.2;
    const barrel = (width - font * 9) / 2;
    const reach = barrel - font * 1.4;
    const stroke = reach * (0.35 + (0.65 * cfg.stroke) / this.largest('stroke', cfg.stroke));
    const piston = font * 0.9;
    const extending = cfg.direction === 'extend';
    const done = this.progress(r);
    const x = left + (extending ? done : 1 - done) * stroke;
    const end = left + stroke + piston;
    const tip = x + piston + stroke + font * 1.6;
    const arrow = extending ? 1 : -1;
    const from = tip + font * (extending ? 0.4 : 3.4);
    const chamber = extending
      ? { x: left, width: x - left }
      : { x: x + piston, width: end - x - piston };

    return svg`<g class=${frozen ? 'old' : ''}>
      <rect class="body" x=${left} y=${y - bore / 2} width=${end - left} height=${bore} />
      <rect class="air" x=${chamber.x} y=${y - bore / 2} width=${Math.max(0, chamber.width)} height=${bore} />
      <rect class="solid" x=${x + piston} y=${y - rod / 2} width=${tip - x - piston} height=${rod} />
      <rect class="solid" x=${x} y=${y - bore / 2} width=${piston} height=${bore} />
      <path class="force" d="M${from} ${y}h${arrow * font * 3}m${-arrow * font} ${-font * 0.6}l${arrow * font} ${font * 0.6}l${-arrow * font} ${font * 0.6}" />
      <text x=${left} y=${y - bore / 2 - font * 0.5}>${frozen ? `${t('before')}: ` : ''}Ø ${formatNumber(cfg.piston)} mm, p = ${formatNumber(cfg.pressure)} bar</text>
      <text x=${tip + font * 0.4} y=${y - font * 1.1}>F</text>
    </g>`;
  }

  /** The size on the screen follows the slider within the limits of the lesson. */
  private largest(name: 'piston' | 'stroke', value: number): number {
    if (this.locked.includes(name)) return value;
    return Math.max(value, this.ranges[name]?.max ?? CYLINDER_PARAMS[name].max / 2);
  }
}

if (!customElements.get('heron-cylinder')) customElements.define('heron-cylinder', HeronCylinder);

declare global {
  interface HTMLElementTagNameMap {
    'heron-cylinder': HeronCylinder;
  }
}
