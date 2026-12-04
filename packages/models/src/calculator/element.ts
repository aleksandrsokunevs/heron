import { html, mathml, nothing } from 'lit';
import { ModelElement } from '../element.ts';
import { createTranslator, formatNumber, formatSignificant } from '../i18n.ts';
import { calculate, calculator, type CalculatorConfig, type Calculation } from './definition.ts';
import { renderFormula, renderSymbol } from './math.ts';

const t = createTranslator({
  invalid: 'Formula nav derīga.',
  undefined: 'nav definēts',
  substituted: 'Ar vērtībām',
});

export class HeronCalculator extends ModelElement {
  protected readonly definition = calculator;
  private result: Calculation | null = null;
  private frozen: Calculation | null = null;

  private get input(): CalculatorConfig {
    return this.config as CalculatorConfig;
  }

  protected calculate(): void {
    const valid = this.input.variables ? this.input : null;
    this.result = valid && calculate(valid, this.values);
    this.frozen = valid && this.compared && calculate(valid, this.compared);
  }

  private format({ value }: Calculation): string {
    if (!Number.isFinite(value)) return t('undefined');
    return `${formatSignificant(value)} ${this.input.result.unit}`.trim();
  }

  protected renderView() {
    const { result, frozen } = this;
    if (!result) return html`<p class="remark">${t('invalid')}</p>`;
    const { symbol, label } = this.input.result;
    const units = Object.fromEntries(this.input.variables.map((v) => [v.name, v.unit]));
    const letters = renderFormula(result.expression, (name) => ({
      content: renderSymbol(name),
      compound: false,
    }));
    const numbers = renderFormula(result.expression, (name) => {
      const value = this.values[name];
      if (typeof value !== 'number') return { content: renderSymbol(name), compound: false };
      const text = mathml`<mrow>${value < 0 ? mathml`<mo>(</mo>` : nothing}<mn>${formatNumber(value, 6)}</mn>${
        units[name] ? mathml`<mspace width="0.2em" /><mtext>${units[name]}</mtext>` : nothing
      }${value < 0 ? mathml`<mo>)</mo>` : nothing}</mrow>`;
      return { content: text, compound: Boolean(units[name]) };
    });
    return html`<div class="chart math">
        <math display="block"><mrow>${renderSymbol(symbol)}<mo>=</mo>${letters}</mrow></math>
        <math display="block" aria-label=${t('substituted')}>
          <mrow>${renderSymbol(symbol)}<mo>=</mo>${numbers}</mrow>
        </math>
      </div>
      <div class="result" role="status">
        ${this.renderMetrics([
          {
            key: 'result',
            label: `${label} ${symbol.replace('_', '')}`.trim(),
            value: this.format(result),
            before: frozen ? this.format(frozen) : undefined,
          },
        ])}
      </div>`;
  }
}

if (!customElements.get('heron-calculator')) {
  customElements.define('heron-calculator', HeronCalculator);
}

declare global {
  interface HTMLElementTagNameMap {
    'heron-calculator': HeronCalculator;
  }
}
