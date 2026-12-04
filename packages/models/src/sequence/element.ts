import { html, nothing, svg } from 'lit';
import { live } from 'lit/directives/live.js';
import { ModelElement } from '../element.ts';
import { createTranslator } from '../i18n.ts';
import { DEFAULT_SEQUENCE, sequence, type SequenceConfigInput } from './definition.ts';
import {
  blockedBy,
  planSequence,
  positionAt,
  stateAt,
  stopAt,
  switchOf,
  type Cylinder,
  type Motion,
  type Move,
  type Plan,
  type SequenceState,
  type Step,
} from './simulate.ts';

const t = createTranslator({
  step: 'Solis',
  run: 'Palaist',
  stop: 'Apturēt',
  switches: 'Bojāti gala slēdži',
  invalid: 'Soļu secība nav derīga.',
  drawing: 'Shēma. {state}',
  diagram: 'Ceļa–soļu diagramma',
  moving: '{step}. solis: {moves}',
  ready: 'Gatavs {step}. solim ({moves}): nospiests {switches}',
  blocked:
    'Secība stāv. {step}. solim ({moves}) vajag signālu no {switches}, bet slēdzis ir bojāts',
  extended: 'izbīdīts',
  retracted: 'ievilkts',
});

type State = { motion: Motion; failed: readonly string[] };

const STOPPED: Motion = { mode: 'stopped', position: 0, at: 0 };
const nameOf = ({ cylinder, to }: Move) => `${cylinder}${to === 1 ? '+' : '−'}`;

export class HeronSequence extends ModelElement<State> {
  protected readonly definition = sequence;
  protected override readonly comparable = false;
  private plan: Plan | null = null;

  private get input(): SequenceConfigInput {
    return this.config;
  }

  protected override initialState(): State {
    return { motion: STOPPED, failed: this.input.failed ?? [] };
  }

  protected calculate(): void {
    const result = planSequence(this.input.sequence ?? DEFAULT_SEQUENCE);
    this.plan = result.ok ? result.plan : null;
  }

  private get position(): number {
    const { motion, failed } = this.state;
    const stepTime = this.values['stepTime'] as number;
    return this.plan ? positionAt(this.plan, motion, failed, stepTime, Date.now()) : 0;
  }

  protected override get moving(): boolean {
    const { plan, position } = this;
    const { motion, failed } = this.state;
    if (!plan || motion.mode === 'stopped') return false;
    if (motion.mode === 'step' && position >= Math.floor(motion.position) + 1) return false;
    return position < stopAt(plan, position, failed);
  }

  /** The motion as it is now, so that a new speed or switch does not move what has happened. */
  private get motionNow(): Motion {
    const { mode } = this.state.motion;
    return {
      mode: mode === 'step' && !this.moving ? 'stopped' : mode,
      position: this.position,
      at: Date.now(),
    };
  }

  protected override change(change: Parameters<ModelElement<State>['change']>[0]): void {
    super.change({ state: { ...this.state, motion: this.motionNow }, ...change });
  }

  private go(mode: Motion['mode']): void {
    this.change({ state: { ...this.state, motion: { ...this.motionNow, mode } } });
  }

  private toggle(name: string): void {
    const { failed } = this.state;
    const next = failed.includes(name) ? failed.filter((f) => f !== name) : [...failed, name];
    this.change({ state: { motion: this.motionNow, failed: next } });
  }

  protected override renderActions() {
    if (!this.plan) return nothing;
    const running = this.state.motion.mode === 'run';
    return html`<button
        type="button"
        class="primary"
        data-action="step"
        ?disabled=${running || this.moving}
        @click=${() => this.go('step')}
      >
        ${t('step')}
      </button>
      <button type="button" data-action="run" @click=${() => this.go(running ? 'stopped' : 'run')}>
        ${t(running ? 'stop' : 'run')}
      </button>`;
  }

  protected override renderExtra() {
    const names = this.plan?.cylinders.flatMap((cylinder) =>
      ([0, 1] as const).map((to) => switchOf({ cylinder, to })),
    );
    if (!names) return nothing;
    return html`<fieldset class="choice switches">
      <legend>${t('switches')}</legend>
      ${names.map(
        (name) =>
          html`<label>
            <input
              type="checkbox"
              name=${name}
              .checked=${live(this.state.failed.includes(name))}
              @change=${() => this.toggle(name)}
            />
            ${name}
          </label>`,
      )}
    </fieldset>`;
  }

  protected renderView() {
    const { plan, position } = this;
    if (!plan) return html`<p class="remark">${t('invalid')}</p>`;
    const state = stateAt(plan, position, this.state.failed);
    const text = this.describeState(plan, state);
    const { width, font } = this.size;
    const columns = Math.max(1, Math.min(plan.cylinders.length, Math.floor(width / (font * 11))));
    const cell = Math.min(width / columns, font * 26);
    const row = font * 13;
    const height = row * Math.ceil(plan.cylinders.length / columns);
    return html`<p class="status" role="status">${text}</p>
      <div class="chart">
        <svg
          class="drawing"
          viewBox="0 0 ${width} ${height}"
          style="height:${height}px"
          role="img"
          aria-label=${t('drawing', { state: this.describePositions(plan, state) })}
          font-size=${font}
          stroke-width=${font * 0.12}
        >
          ${plan.cylinders.map(
            (cylinder, i) =>
              svg`<g transform="translate(${(i % columns) * cell} ${Math.floor(i / columns) * row})">
                ${this.renderCylinder(cylinder, state, cell)}
              </g>`,
          )}
        </svg>
        ${this.renderDiagram(plan, position, state)}
      </div>`;
  }

  private describeState(plan: Plan, { step, moving }: SequenceState): string {
    const { moves, needs } = plan.steps[step] as Step;
    const names = moves.map(nameOf).join(' ');
    if (moving) return t('moving', { step: step + 1, moves: names });
    const blocked = blockedBy(plan, step, this.state.failed);
    return t(blocked.length > 0 ? 'blocked' : 'ready', {
      step: step + 1,
      moves: names,
      switches: (blocked.length > 0 ? blocked : needs).join(', '),
    });
  }

  private describePositions({ cylinders }: Plan, { positions }: SequenceState): string {
    const text = (c: Cylinder) => t((positions[c] ?? 0) > 0.5 ? 'extended' : 'retracted');
    return cylinders.map((c) => `${c}: ${text(c)}`).join(', ');
  }

  /** Cylinder, its limit switches and the 5/2 valve with two coils below it. */
  private renderCylinder(cylinder: Cylinder, state: SequenceState, width: number) {
    const { font } = this.size;
    const f = (value: number) => value * font;
    const left = f(1.2);
    const barrel = (width - f(3.4)) / 2;
    const [top, bore, piston] = [f(1.8), f(2.2), f(0.6)];
    const middle = top + bore / 2;
    const travel = barrel - piston;
    const at = state.positions[cylinder] as number;
    const x = left + at * travel;
    const tip = (position: number) => left + position * travel + barrel + f(0.5);
    const extends_ = state.valves[cylinder] === 1;

    // The valve: ports stay, the body with two squares moves over them.
    const square = f(2.4);
    const ports = left + barrel / 2 - square / 2;
    const valveTop = top + bore + f(2.6);
    const body = extends_ ? ports : ports - square;
    const [p4, p2] = [ports + square * 0.25, ports + square * 0.75];
    const [p5, p1, p3] = [p4, ports + square / 2, p2];
    const bottom = valveTop + square;
    const [portLeft, portRight] = [left + f(0.4), left + barrel - f(0.4)];
    const bend = top + bore + f(1.3);
    const line = (on: boolean) => (on ? 'pipe on' : 'pipe');
    const arrow = (x1: number, y1: number, x2: number, y2: number) => {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = [2.7, -2.7].map(
        (turn) =>
          `M${x2} ${y2}l${(f(0.45) * Math.cos(angle + turn)).toFixed(1)} ${(f(0.45) * Math.sin(angle + turn)).toFixed(1)}`,
      );
      return `M${x1} ${y1}L${x2} ${y2}${head.join('')}`;
    };
    const [a, b, c] = [0.25, 0.5, 0.75].map((part) => part * square) as [number, number, number];
    const second = body + square;

    const coil = (to: 0 | 1) => {
      const on = state.signals.some((m) => m.cylinder === cylinder && m.to === to);
      const start = to === 1 ? body - f(1.2) : body + 2 * square;
      return svg`<rect class=${on ? 'body lit' : 'body'} x=${start} y=${valveTop + f(0.6)} width=${f(1.2)} height=${f(1.2)} />
        <path class="wire" d="M${start} ${valveTop + f(1.8)}l${f(1.2)} ${-f(1.2)}" />
        <text class="small" x=${start + f(0.6)} y=${valveTop + f(2.7)} text-anchor="middle">${nameOf({ cylinder, to })}</text>`;
    };

    const limit = (to: 0 | 1) => {
      const name = switchOf({ cylinder, to });
      const failed = this.state.failed.includes(name);
      const on = state.pressed.includes(name);
      const [sx, sy] = [tip(to), middle + f(0.9)];
      return svg`<g data-switch=${name} class=${on ? 'limit on' : 'limit'}>
        <circle cx=${sx} cy=${sy + f(0.3)} r=${f(0.35)} />
        ${
          failed
            ? svg`<path class="fault" d="M${sx - f(0.6)} ${sy - f(0.3)}l${f(1.2)} ${f(1.2)}m0 ${-f(1.2)}l${-f(1.2)} ${f(1.2)}" />`
            : nothing
        }
        <text class="small" x=${sx} y=${sy + f(1.7)} text-anchor="middle">${name}</text>
      </g>`;
    };

    return svg`<text class="strong" x=${left} y=${top - f(0.5)}>${cylinder}</text>
      <path class=${line(extends_)} d="M${portLeft} ${top + bore}V${bend}H${p4}V${valveTop}" />
      <path class=${line(!extends_)} d="M${portRight} ${top + bore}V${bend + f(0.5)}H${p2}V${valveTop}" />
      <rect class="body" x=${left} y=${top} width=${barrel} height=${bore} />
      <rect class="air" x=${extends_ ? left : x + piston} y=${top}
        width=${Math.max(0, extends_ ? x - left : left + barrel - x - piston)} height=${bore} />
      <rect class="solid" x=${x + piston} y=${middle - f(0.25)} width=${tip(at) - x - piston} height=${f(0.5)} />
      <rect class="solid" x=${x} y=${top} width=${piston} height=${bore} />
      <rect class="solid" x=${tip(at) - f(0.2)} y=${middle - f(0.7)} width=${f(0.4)} height=${f(1.4)} />
      ${limit(0)} ${limit(1)}
      <rect class="body" x=${body} y=${valveTop} width=${square} height=${square} />
      <rect class="body" x=${second} y=${valveTop} width=${square} height=${square} />
      <path class="wire" d="${arrow(body + b, bottom, body + a, valveTop)}${arrow(body + c, valveTop, body + c, bottom)}${arrow(second + b, bottom, second + c, valveTop)}${arrow(second + a, valveTop, second + a, bottom)}" />
      <path class="wire" d="M${body + a} ${bottom}v${-f(0.4)}m${-f(0.3)} 0h${f(0.6)}M${second + c} ${bottom}v${-f(0.4)}m${-f(0.3)} 0h${f(0.6)}" />
      ${coil(1)} ${coil(0)}
      <path class="pipe on" d="M${p1} ${bottom}v${f(1.1)}" />
      <path class="solid" d="M${p1} ${bottom + f(1.1)}l${f(0.5)} ${f(0.8)}h${-f(1)}z" />
      <path class="wire" d="M${p5} ${bottom}v${f(0.3)}l${-f(0.3)} ${f(0.5)}h${f(0.6)}l${-f(0.3)} ${-f(0.5)}M${p3} ${bottom}v${f(0.3)}l${-f(0.3)} ${f(0.5)}h${f(0.6)}l${-f(0.3)} ${-f(0.5)}" />`;
  }

  /** How each cylinder moves step by step, with a line at the present moment. */
  private renderDiagram({ cylinders, steps }: Plan, position: number, state: SequenceState) {
    const { width, font } = this.size;
    const left = font * 2.2;
    const right = width - font * 0.6;
    const top = font * 1.7;
    const row = font * 2.2;
    const height = top + row * cylinders.length + font * 0.4;
    const x = (step: number) => left + ((right - left) * step) / steps.length;
    const y = (index: number, at: number) => top + row * index + row * (0.85 - 0.65 * at);
    const now = x(position % steps.length);
    const crowded = (right - left) / steps.length < font * 3.4;
    return html`<svg
      class="plot"
      viewBox="0 0 ${width} ${height}"
      style="height:${height}px"
      role="img"
      aria-label=${t('diagram')}
      font-size=${font}
    >
      <rect class="active" x=${x(state.step)} y="0" width=${x(1) - x(0)} height=${height} />
      ${steps.map(
        (step, i) =>
          svg`<text x=${(x(i) + x(i + 1)) / 2} y=${font} text-anchor="middle">${
            crowded ? i + 1 : `${i + 1}. ${step.moves.map(nameOf).join('')}`
          }</text>`,
      )}
      ${[...steps, null].map(
        (_, i) => svg`<line class="grid" x1=${x(i)} x2=${x(i)} y1=${top} y2=${height} />`,
      )}
      ${cylinders.map(
        (c, i) =>
          svg`<text x=${font * 0.4} y=${y(i, 0.35)}>${c}</text>
            <path class="y" d="M${steps
              .map(
                (s, k) =>
                  `${x(k)} ${y(i, s.from[c] as number)}L${x(k + 1)} ${y(i, s.to[c] as number)}`,
              )
              .join('L')}" />`,
      )}
      <line class="now" x1=${now} x2=${now} y1=${top - font * 0.4} y2=${height} />
    </svg>`;
  }
}

if (!customElements.get('heron-sequence')) customElements.define('heron-sequence', HeronSequence);

declare global {
  interface HTMLElementTagNameMap {
    'heron-sequence': HeronSequence;
  }
}
