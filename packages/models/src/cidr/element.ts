import { css, html } from 'lit';
import { ModelElement, type Metric } from '../element.ts';
import { createTranslator } from '../i18n.ts';
import { modelStyles } from '../styles.ts';
import { cidr } from './definition.ts';
import { binary, dotted, subnet, type CidrConfig, type CidrResult } from './simulate.ts';

const t = createTranslator({
  bits: 'Adrese bitos',
  bitsLabel:
    'Adrese, maska un tīkls bitos. Pirmie {prefix} biti ir tīkla daļa, pārējie {rest} ir mezgla daļa.',
  address: 'Adrese',
  mask: 'Maska',
  network: 'Tīkls',
  networkPart: 'Tīkla daļa ({count} biti)',
  hostPart: 'Mezgla daļa ({count} biti)',
  networkAddress: 'Tīkla adrese',
  broadcast: 'Apraides adrese',
  first: 'Pirmais mezgls',
  last: 'Pēdējais mezgls',
  hosts: 'Mezglu skaits',
  maskValue: 'Maska',
});

const count = (value: number) => value.toLocaleString('lv-LV');

export class HeronCidr extends ModelElement {
  static override styles = [
    modelStyles,
    css`
      .bits {
        width: 100%;
        margin: 0 0 0.75em;
        border-collapse: collapse;
        font-family: var(--font-value, ui-monospace, monospace);
        font-variant-numeric: tabular-nums;
      }
      .bits caption {
        margin-bottom: 0.4em;
        color: var(--muted);
        font-size: 0.85em;
        text-align: left;
      }
      .bits th {
        padding: 0.3em 0.75em 0.3em 0;
        font-family: var(--font-body, inherit);
        font-weight: 500;
        text-align: left;
        white-space: nowrap;
      }
      .bits td {
        padding: 0.3em 0;
        border-top: 1px solid var(--line);
        letter-spacing: 0.04em;
        white-space: nowrap;
      }
      .bits .dotted {
        padding-left: 1em;
        color: var(--muted);
        text-align: right;
      }
      .net {
        font-weight: 700;
        text-decoration: underline;
        text-decoration-color: var(--y);
        text-decoration-thickness: 0.15em;
        text-underline-offset: 0.25em;
      }
      .host {
        color: var(--muted);
      }
      .split {
        display: flex;
        gap: 1.5em;
        margin: 0 0 0.5em;
        font-size: 0.85em;
      }
      /* An address with its prefix is 18 characters wide: the columns must fit one. */
      .metrics,
      .layout .metrics {
        grid-template-columns: repeat(auto-fill, minmax(11.5em, 1fr));
      }
      .metrics dd {
        overflow-wrap: anywhere;
      }
      .split .net,
      .split .host {
        font-family: var(--font-body, inherit);
      }
    `,
  ];

  protected readonly definition = cidr;
  private result!: CidrResult;
  private frozen: CidrResult | null = null;

  protected calculate(): void {
    this.result = subnet(this.values as CidrConfig);
    this.frozen = this.compared && subnet(this.compared as CidrConfig);
  }

  private metricsOf(r: CidrResult): Metric[] {
    const { prefix } = this.values as CidrConfig;
    return [
      { key: 'network', label: t('networkAddress'), value: `${dotted(r.network)}/${prefix}` },
      { key: 'broadcast', label: t('broadcast'), value: dotted(r.broadcast) },
      { key: 'first', label: t('first'), value: dotted(r.first) },
      { key: 'last', label: t('last'), value: dotted(r.last) },
      { key: 'hosts', label: t('hosts'), value: count(r.hosts) },
      { key: 'mask', label: t('maskValue'), value: dotted(r.mask) },
    ];
  }

  /** The bits of one value with the network part marked; the dots between octets stay. */
  private renderBits(value: number, prefix: number) {
    const text = binary(value);
    // Each dot comes after eight bits, so the position in the text is the bit plus the dots before it.
    const cut = prefix + Math.floor(Math.max(0, prefix - 1) / 8);
    const net = prefix === 0 ? '' : text.slice(0, cut);
    return html`<span class="net">${net}</span><span class="host">${text.slice(net.length)}</span>`;
  }

  protected renderView() {
    const { prefix } = this.values as CidrConfig;
    const r = this.result;
    const old = this.frozen ? this.metricsOf(this.frozen) : [];
    const rows = [
      ['address', r.address],
      ['mask', r.mask],
      ['network', r.network],
    ] as const;
    return html`<div class="chart">
        <p class="split" aria-hidden="true">
          <span class="net">${t('networkPart', { count: prefix })}</span>
          <span class="host">${t('hostPart', { count: 32 - prefix })}</span>
        </p>
        <table class="bits" aria-label=${t('bitsLabel', { prefix, rest: 32 - prefix })}>
          <tbody>
            ${rows.map(
              ([key, value]) =>
                html`<tr data-row=${key}>
                  <th scope="row">${t(key)}</th>
                  <td>${this.renderBits(value, prefix)}</td>
                  <td class="dotted">${dotted(value)}</td>
                </tr>`,
            )}
          </tbody>
        </table>
      </div>
      ${this.renderMetrics(
        this.metricsOf(r).map((metric, i) => ({ ...metric, before: old[i]?.value })),
      )}`;
  }
}

if (!customElements.get('heron-cidr')) customElements.define('heron-cidr', HeronCidr);

declare global {
  interface HTMLElementTagNameMap {
    'heron-cidr': HeronCidr;
  }
}
