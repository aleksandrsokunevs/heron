import { html, nothing } from 'lit';
import { extent } from '../chart.ts';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator, formatSignificant } from '../i18n.ts';
import type { Plot } from '../plot.ts';
import { renderLegend, renderPlot } from '../plot.ts';
import { custom } from './definition.ts';
import { checkModelFile, labelOf, unitOf, type ModelCheck, type Result } from './engine.ts';
import type { ModelFile, ModelView } from './format.ts';
import { describeModelFile } from './prompt.ts';

const t = createTranslator({
  invalid: 'Modelis nav derīgs: {problem}',
  noModel: 'Modelis vēl nav izvēlēts.',
  time: 'Laiks t, {unit}',
  frozen: 'Iesaldētā līkne',
  label: 'Grafiks: {lines}. Beigās {last}.',
  broken: 'Aprēķins apstājās pie t = {time}: iznāca dalīšana ar nulli vai cits nederīgs skaitlis.',
  undefined: 'nav definēts',
});

const named = (file: ModelFile, name: string) => {
  const unit = unitOf(file, name);
  return `${labelOf(file, name)} ${name.replace('_', '')}${unit ? `, ${unit}` : ''}`;
};

/** Room for the values: from zero, unless something is below it. */
const span = (values: number[]): [number, number] => {
  const [low, high] = extent(values.filter(Number.isFinite));
  if (!Number.isFinite(low)) return [0, 1];
  const bottom = Math.min(0, low);
  return high > bottom ? [bottom, high] : [bottom, bottom + 1];
};

export class HeronCustom extends ModelElement {
  protected readonly definition = custom;
  private result: Result | null = null;
  private frozen: Result | null = null;

  private get check(): ModelCheck {
    return checkModelFile(this.config['model']);
  }

  override describe(): string {
    const { file } = this.check;
    return file ? describeModelFile(file) : custom.describe();
  }

  protected calculate(): void {
    const { check } = this;
    const numbers = (values: object) => values as Readonly<Record<string, number>>;
    this.result = check.ok ? check.calculate(numbers(this.values)) : null;
    this.frozen = check.ok && this.compared ? check.calculate(numbers(this.compared)) : null;
  }

  private format(file: ModelFile, name: string, value: number | undefined): string {
    if (value === undefined || !Number.isFinite(value)) return t('undefined');
    return `${formatSignificant(value)} ${unitOf(file, name)}`.trim();
  }

  private renderValues(file: ModelFile, view: Extract<ModelView, { type: 'values' }>) {
    const metrics: Metric[] = view.show.map((name) => ({
      key: name,
      label: `${labelOf(file, name)} ${name.replace('_', '')}`,
      value: this.format(file, name, this.result?.values[name]),
      before: this.frozen ? this.format(file, name, this.frozen.values[name]) : undefined,
    }));
    return html`<div class="result" role="status">${this.renderMetrics(metrics)}</div>`;
  }

  private renderChart(file: ModelFile, view: Extract<ModelView, { type: 'chart' }>) {
    const series = this.result?.series;
    if (!series || !file.simulation) return nothing;
    const timeUnit = file.simulation.time.unit;
    const changing = view.lines.filter((name) => Object.hasOwn(series.lines, name));
    const fixed = view.lines.filter((name) => !Object.hasOwn(series.lines, name));
    // The unit of the first line is on the left; the other one, if any, on the right.
    const leftUnit = unitOf(file, view.lines[0] as string);
    const onRight = (name: string) => unitOf(file, name) !== leftUnit;
    const end = series.t.at(-1) ?? 0;
    const levelOf = (name: string) => this.result?.values[name] ?? 0;

    const lines: Plot['lines'] = [];
    const first = changing[0];
    const frozen = first && this.frozen?.series;
    if (frozen && first) {
      lines.push({
        kind: 'frozen',
        xs: frozen.t,
        ys: frozen.lines[first] ?? [],
        right: onRight(first),
      });
    }
    changing.forEach((name, i) => {
      lines.push({
        kind: i === 0 ? 'y' : 'u',
        xs: series.t,
        ys: series.lines[name] ?? [],
        right: onRight(name),
      });
    });
    const levels = fixed
      .filter((name) => !onRight(name))
      .map((name) => ({ kind: 'sp' as const, value: levelOf(name) }));
    for (const name of fixed.filter(onRight)) {
      lines.push({ kind: 'u', xs: [0, end], ys: [levelOf(name), levelOf(name)], right: true });
    }
    const valuesOn = (right: boolean) => [
      ...lines.filter((l) => Boolean(l.right) === right).flatMap((l) => l.ys),
      ...(right ? [] : levels.map((l) => l.value)),
    ];
    const hasRight = view.lines.some(onRight);
    const lastOf = (name: string) =>
      `${name.replace('_', '')} = ${this.format(file, name, series.lines[name]?.at(-1) ?? levelOf(name))}`;

    return html`${renderLegend([
        ...changing.map((name, i) => ({
          kind: i === 0 ? ('y' as const) : ('u' as const),
          text: named(file, name),
        })),
        ...fixed.map((name) => ({
          kind: onRight(name) ? ('u' as const) : ('sp' as const),
          text: named(file, name),
        })),
        ...(frozen ? [{ kind: 'frozen' as const, text: t('frozen') }] : []),
      ])}
      <div class="chart">
        ${renderPlot(
          {
            label: t('label', {
              lines: view.lines.map((name) => labelOf(file, name)).join(', '),
              last: changing.map(lastOf).join(', '),
            }),
            x: { max: end > 0 ? end : 1, label: t('time', { unit: timeUnit }) },
            y: span(valuesOn(false)),
            right: hasRight ? span(valuesOn(true)) : null,
            levels,
            lines,
          },
          this.size,
        )}
      </div>
      ${
        series.broken
          ? html`<p class="remark" role="alert">
              ${t('broken', { time: `${formatSignificant(end)} ${timeUnit}` })}
            </p>`
          : nothing
      }`;
  }

  protected renderView() {
    const { check } = this;
    if (!check.file && !this.config['model']) return html`<p class="remark">${t('noModel')}</p>`;
    if (!check.ok) {
      const [first] = check.problems;
      const problem = first ? `${first.path.join('.')}: ${first.message}` : '';
      return html`<p class="remark" role="alert">${t('invalid', { problem })}</p>`;
    }
    const { file } = check;
    return html`${file.view.map((view) =>
      view.type === 'chart' ? this.renderChart(file, view) : this.renderValues(file, view),
    )}`;
  }
}

if (!customElements.get('heron-custom')) customElements.define('heron-custom', HeronCustom);

declare global {
  interface HTMLElementTagNameMap {
    'heron-custom': HeronCustom;
  }
}
