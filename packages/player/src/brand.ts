import type { Brand, BrandFont } from '@heron/schema';
import { html, nothing } from 'lit';

type Rgb = [number, number, number];

const parse = (color: string): Rgb =>
  [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16)) as Rgb;

const format = (rgb: Rgb) =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

/** Relative luminance as WCAG defines it. */
function luminance(color: string): number {
  const [r, g, b] = parse(color).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

/** The darkest background that text in the brand colours is put on. */
const PANEL = '#eef2f6';
const READABLE = 4.5;

/** The same hue, as dark as text needs; a yellow school colour would not be readable on white. */
export function readable(color: string): string {
  let rgb = parse(color);
  while (contrast(format(rgb), PANEL) < READABLE) rgb = rgb.map((value) => value * 0.95) as Rgb;
  return format(rgb);
}

/** Text on a surface of the brand colour. */
export const textOn = (color: string) =>
  contrast(color, '#ffffff') >= contrast(color, '#000000') ? '#ffffff' : '#000000';

const FALLBACK = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', sans-serif";

const fontFaces = (family: string, font: BrandFont | undefined) =>
  (font?.faces ?? []).map(
    ({ weight, data, unicodeRange }) =>
      `@font-face{font-family:"${family}";font-weight:${weight};src:url("${data}")` +
      `${unicodeRange ? `;unicode-range:${unicodeRange}` : ''}}`,
  );

/** Everything in a validated brand is safe here: colours and data have a fixed format. */
export function brandCss({ colors, fonts }: Brand): string {
  const variables = [
    colors.primary &&
      `--accent:${readable(colors.primary)};--fill:${colors.primary};--on-fill:${textOn(colors.primary)}`,
    colors.heading && `--heading:${readable(colors.heading)}`,
    fonts.body && `--font-body:"heron-body",${FALLBACK}`,
    fonts.heading && `--font-heading:"heron-heading",${FALLBACK}`,
  ].filter(Boolean);
  return [
    ...fontFaces('heron-body', fonts.body),
    ...fontFaces('heron-heading', fonts.heading),
    `:root.branded{${variables.join(';')}}`,
  ].join('\n');
}

const STYLE_ID = 'heron-brand-style';

/** Gives the page the look of the school; null returns to the look of Heron. */
export function applyBrand(brand: Brand | null): void {
  const current = document.getElementById(STYLE_ID);
  document.documentElement.classList.toggle('branded', brand !== null);
  if (!brand) {
    current?.remove();
    return;
  }
  const style = current ?? document.createElement('style');
  style.id = STYLE_ID;
  const css = brandCss(brand);
  // Setting the same text again would load the fonts again.
  if (style.textContent !== css) style.textContent = css;
  if (!current) document.head.append(style);
}

export function renderLogo(brand: Brand | null) {
  if (brand?.logo) return html`<img class="logo" src=${brand.logo} alt=${brand.name} />`;
  return brand?.name ? html`<span class="logo">${brand.name}</span>` : nothing;
}
