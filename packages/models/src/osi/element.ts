import { css, html, nothing, svg } from 'lit';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator } from '../i18n.ts';
import { modelStyles } from '../styles.ts';
import { DEFAULT_MESSAGE, osi, type OsiConfigInput } from './definition.ts';
import {
  encapsulate,
  LAST,
  LAYERS,
  momentAt,
  positionAt,
  sizeWith,
  STAGES,
  type Frame,
  type Header,
  type Layer,
  type Motion,
  type Protocol,
  type Stage,
} from './simulate.ts';

const t = createTranslator({
  step: 'Solis',
  run: 'Palaist',
  stop: 'Apturēt',
  sender: 'Sūtītājs',
  receiver: 'Saņēmējs',
  'layer.application': '7–5 Lietotnes',
  'layer.transport': '4 Transporta',
  'layer.network': '3 Tīkla',
  'layer.link': '2 Kanāla',
  'layer.physical': '1 Fiziskais',
  'pdu.data': 'Dati',
  'pdu.tcp': 'Segments',
  'pdu.udp': 'Datagramma',
  'pdu.packet': 'Pakete',
  'pdu.frame': 'Kadrs',
  'pdu.bits': 'Biti',
  'sender.application': 'Lietotne nodod datus "{message}".',
  'sender.transport': 'Pievienota {name} galvene ({bytes} B).',
  'sender.network': 'Pievienota IP galvene ({bytes} B).',
  'sender.link': 'Pievienota Ethernet galvene un kontrolsumma.',
  'sender.physical': 'Kadrs pārvērsts bitos un iet pa vadu.',
  'receiver.physical': 'Biti saņemti un salikti kadrā.',
  'receiver.link': 'Kontrolsumma pārbaudīta, kadrs ir vesels.',
  'receiver.network': 'Ethernet galvene noņemta.',
  'receiver.transport': 'IP galvene noņemta.',
  'receiver.application': '{name} galvene noņemta, lietotne saņem "{message}".',
  status: '{side}, {layer} slānis. {action} {pdu}, {size} B.',
  drawing: 'Slāņi. {status}',
  headers: 'Galvenes',
  absent: 'Šobrīd datiem nav šīs galvenes:',
  data: 'Dati',
  trailer: 'FCS',
  wire: 'Vads',
  bits: '{count} biti',
  'field.sourcePort': 'avota ports',
  'field.destinationPort': 'mērķa ports',
  'field.sequence': 'secības nr.',
  'field.length': 'garums',
  'field.sourceIp': 'avots',
  'field.destinationIp': 'mērķis',
  'field.ttl': 'TTL',
  'field.protocol': 'protokols',
  'field.destinationMac': 'mērķa MAC',
  'field.sourceMac': 'avota MAC',
  'field.type': 'tips',
  'field.padding': 'papildinājums',
  pdu: 'Datu vienība',
  size: 'Izmērs',
  overhead: 'Galvenes',
  useful: 'Lietderīgā daļa',
});

type Key = Parameters<typeof t>[0];
type State = { motion: Motion };
const STOPPED: Motion = { mode: 'stopped', position: 0, at: 0 };
const bytes = (value: number) => `${value} B`;

export class HeronOsi extends ModelElement<State> {
  static override styles = [
    modelStyles,
    css`
      .layer {
        fill: var(--raised, #fff);
        stroke: var(--line);
        stroke-width: 1;
      }
      .layer.here {
        fill: var(--y);
        fill-opacity: 0.14;
        stroke: var(--y);
        stroke-width: 2;
      }
      .part {
        stroke: var(--ink);
        stroke-width: 1;
      }
      .part.header {
        fill: var(--y);
        fill-opacity: 0.22;
      }
      .part.data {
        fill: var(--raised, #fff);
      }
      .part.trailer {
        fill: var(--u);
        fill-opacity: 0.3;
      }
      .part.bits {
        fill: var(--raised, #fff);
        stroke-dasharray: 0.25em 0.2em;
      }
      .pulse {
        fill: var(--y);
      }
      .headers {
        margin: 0.25em 0 0.75em;
        font-size: 0.85em;
      }
      .headers div {
        display: flex;
        gap: 0.6em;
        padding: 0.2em 0;
        border-top: 1px solid var(--line);
      }
      .headers dt {
        min-width: 7.5em;
        font-weight: 600;
      }
      .headers .absent {
        color: var(--muted);
      }
      .headers .absent dt {
        font-weight: 400;
      }
      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .headers dd {
        margin: 0;
        font-family: var(--font-value, inherit);
        font-variant-numeric: tabular-nums;
      }
    `,
  ];

  protected readonly definition = osi;
  protected override readonly comparable = false;
  private unit!: Frame;

  private get input(): OsiConfigInput {
    return this.config;
  }

  private get message(): string {
    return this.input.message ?? DEFAULT_MESSAGE;
  }

  private get protocol(): Protocol {
    return this.values['protocol'] as Protocol;
  }

  protected override initialState(): State {
    return { motion: STOPPED };
  }

  protected calculate(): void {
    this.unit = encapsulate(this.message, this.protocol);
  }

  private get position(): number {
    return positionAt(this.state.motion, this.values['stepTime'] as number, Date.now());
  }

  protected override get moving(): boolean {
    const { mode, position } = this.state.motion;
    if (mode === 'stopped') return false;
    const limit = mode === 'step' ? Math.min(LAST, Math.floor(position) + 1) : LAST;
    return this.position < limit;
  }

  /** The motion as it is now, so that a new speed does not move what has happened. */
  private get motionNow(): Motion {
    const { mode } = this.state.motion;
    return { mode: this.moving ? mode : 'stopped', position: this.position, at: Date.now() };
  }

  protected override change(change: Parameters<ModelElement<State>['change']>[0]): void {
    super.change({ state: { motion: this.motionNow }, ...change });
  }

  private go(mode: Motion['mode']): void {
    const now = this.motionNow;
    // At the end, running starts over.
    const position = mode !== 'stopped' && now.position >= LAST ? 0 : now.position;
    this.change({ state: { motion: { ...now, mode, position } } });
  }

  protected override renderActions() {
    const running = this.state.motion.mode === 'run' && this.moving;
    return html`<button
        type="button"
        class="primary"
        data-action="step"
        ?disabled=${running || this.moving || this.position >= LAST}
        @click=${() => this.go('step')}
      >
        ${t('step')}
      </button>
      <button type="button" data-action="run" @click=${() => this.go(running ? 'stopped' : 'run')}>
        ${t(running ? 'stop' : 'run')}
      </button>`;
  }

  private pduOf(stage: Stage): string {
    if (stage.layer === 'physical') return t('pdu.bits');
    return t(['pdu.data', `pdu.${this.protocol}`, 'pdu.packet', 'pdu.frame'][stage.headers] as Key);
  }

  private statusOf(stage: Stage): string {
    const transport = this.unit.headers[0] as Header;
    const ip = this.unit.headers[1] as Header;
    const action = t(`${stage.side}.${stage.layer}`, {
      message: this.message,
      name: transport.name,
      bytes: stage.layer === 'network' ? ip.bytes : transport.bytes,
    });
    return t('status', {
      side: t(stage.side),
      layer: t(`layer.${stage.layer}`).toLowerCase(),
      action,
      pdu: this.pduOf(stage),
      size: sizeWith(this.unit, stage.headers),
    });
  }

  private metricsOf(stage: Stage): Metric[] {
    const size = sizeWith(this.unit, stage.headers);
    const { data } = this.unit;
    return [
      { key: 'pdu', label: t('pdu'), value: this.pduOf(stage) },
      {
        key: 'size',
        label: t('size'),
        value: stage.layer === 'physical' ? t('bits', { count: size * 8 }) : bytes(size),
      },
      { key: 'overhead', label: t('overhead'), value: bytes(size - data) },
      {
        key: 'useful',
        label: t('useful'),
        value: `${size === 0 ? 100 : Math.round((data / size) * 100)} %`,
      },
    ];
  }

  protected renderView() {
    const position = this.position;
    const { stage, next, progress } = momentAt(position);
    // What is said changes only when a step is done, not while the data moves.
    const shown = STAGES[Math.floor(position)] as Stage;
    const status = this.statusOf(shown);
    return html`<p class="status" role="status">${status}</p>
      <div class="chart">${this.renderDrawing(stage, next, progress, status)}</div>
      ${this.renderHeaders(shown)} ${this.renderMetrics(this.metricsOf(shown))}`;
  }

  /** All headers, outer first, so that the height stays; those the data does not have are pale. */
  private renderHeaders(stage: Stage) {
    const all = [...this.unit.headers].reverse();
    return html`<dl class="headers" aria-label=${t('headers')}>
      ${all.map((h) => {
        const has = this.unit.headers.indexOf(h) < stage.headers;
        return html`<div data-header=${h.name} class=${has ? 'has' : 'absent'}>
          <dt>${h.name}, ${bytes(h.bytes + h.trailer)}</dt>
          <dd>
            ${has ? '' : html`<span class="visually-hidden">${t('absent')}</span>`}
            ${h.fields.map((f) => `${t(`field.${f.key}` as Key)} ${f.value}`).join(' · ')}
          </dd>
        </div>`;
      })}
    </dl>`;
  }

  private renderDrawing(stage: Stage, next: Stage, progress: number, status: string) {
    const { width, font } = this.size;
    const f = (value: number) => value * font;
    const column = Math.min(f(8.5), width * 0.24);
    const top = f(1.6);
    const row = f(2.1);
    const rowOf = (layer: Layer) => LAYERS.indexOf(layer);
    const bottom = top + LAYERS.length * row;
    const wire = bottom + f(0.5);
    const height = wire + f(1.5);
    const right = width - column;
    const middle = { left: column + f(1), right: right - f(1) };

    const box = (side: Stage['side'], layer: Layer) => {
      const x = side === 'sender' ? 0 : right;
      const y = top + rowOf(layer) * row;
      const here = stage.side === side && stage.layer === layer;
      return svg`<rect class=${here ? 'layer here' : 'layer'} x=${x} y=${y} width=${column}
          height=${row - f(0.35)} rx=${f(0.2)} />
        <text class="small" x=${x + f(0.5)} y=${y + row / 2 + f(0.1)}>${t(`layer.${layer}`)}</text>`;
    };

    // The data moves between rows; on the wire it stays in the row of the physical layer.
    const y =
      top + (rowOf(stage.layer) + (rowOf(next.layer) - rowOf(stage.layer)) * progress) * row;
    const crossing = stage.side !== next.side;
    const pulse = crossing
      ? svg`<circle class="pulse" cx=${column / 2 + right * progress}
          cy=${wire} r=${f(0.35)} />`
      : nothing;

    return svg`<svg class="drawing" viewBox="0 0 ${width} ${height}" style="height:${height}px"
        role="img" aria-label=${t('drawing', { status })} font-size=${font}>
      <text class="strong" x="0" y=${f(1)}>${t('sender')}</text>
      <text class="strong" x=${width} y=${f(1)} text-anchor="end">${t('receiver')}</text>
      ${LAYERS.map((layer) => svg`${box('sender', layer)}${box('receiver', layer)}`)}
      <path class="wire" d="M${column / 2} ${bottom - f(0.35)}V${wire}H${right + column / 2}V${bottom - f(0.35)}" />
      <text class="small" x=${width / 2} y=${wire + f(1.2)} text-anchor="middle">${t('wire')}</text>
      ${pulse}
      ${this.renderUnit(stage, next, progress, middle, y + f(0.15), row - f(0.65))}
    </svg>`;
  }

  /** The data with its headers: the outer one on the left, the checksum on the right. */
  private renderUnit(
    stage: Stage,
    next: Stage,
    progress: number,
    { left, right }: { left: number; right: number },
    y: number,
    height: number,
  ) {
    const f = (value: number) => value * this.size.font;
    // A header that is being added or removed grows or shrinks.
    const shown = (index: number) => {
      const [from, to] = [stage.headers > index ? 1 : 0, next.headers > index ? 1 : 0];
      return from + (to - from) * progress;
    };
    const bits = stage.layer === 'physical' && (progress === 0 || next.layer === 'physical');
    const label = this.message.length > 10 ? `${this.message.slice(0, 9)}…` : this.message;
    type Part = { kind: string; text: string; width: number };
    const [transport, network, link] = this.unit.headers as [Header, Header, Header];
    const parts: Part[] = [
      { kind: 'header', text: link.name, width: f(5.6) * shown(2) },
      { kind: 'header', text: network.name, width: f(2.6) * shown(1) },
      { kind: 'header', text: transport.name, width: f(3.2) * shown(0) },
      { kind: 'data', text: `"${label}"`, width: f(Math.max(4, label.length * 0.62 + 1.4)) },
      { kind: 'trailer', text: t('trailer'), width: f(3) * shown(2) },
    ];
    const total = parts.reduce((sum, p) => sum + p.width, 0);
    const scale = Math.min(1, (right - left) / total);
    let x = left + (right - left - total * scale) / 2;
    if (bits) {
      return svg`<g class="unit"><rect class="part bits" x=${x} y=${y} width=${total * scale} height=${height} />
        <text class="small" x=${x + (total * scale) / 2} y=${y + height / 2 + f(0.3)} text-anchor="middle"
          >0100 0101 0110 …</text></g>`;
    }
    return svg`<g class="unit">${parts.map((part) => {
      const width = part.width * scale;
      const at = x;
      x += width;
      if (width < 0.5) return nothing;
      return svg`<rect class="part ${part.kind}" x=${at} y=${y} width=${width} height=${height} />
        ${
          width > f(1.8)
            ? svg`<text class="small" x=${at + width / 2} y=${y + height / 2 + f(0.3)}
                text-anchor="middle">${part.text}</text>`
            : nothing
        }`;
    })}</g>`;
  }
}

if (!customElements.get('heron-osi')) customElements.define('heron-osi', HeronOsi);

declare global {
  interface HTMLElementTagNameMap {
    'heron-osi': HeronOsi;
  }
}
