import { PAGE_LAYOUTS, TITLE_LAYOUTS, type PageLayout, type TitleLayout } from '@heron/schema';
import { html, svg } from 'lit';
import { live } from 'lit/directives/live.js';
import { t } from '../messages.ts';

const bar = (x: number, y: number, width: number, name = 'text') =>
  svg`<rect class=${name} x=${x} y=${y} width=${width} height="3" />`;
const lines = (x: number, y: number, width: number) =>
  [0, 6, 12].map((offset, index) => bar(x, y + offset, index === 2 ? width * 0.6 : width));
const image = (x: number) => svg`<rect class="image" x=${x} y="13" width="24" height="18" />`;
const title = bar(6, 6, 26, 'title');

/** Little drawings of the slides, so that a layout can be chosen by its look. */
const PAGE_DRAWINGS = {
  default: [title, lines(6, 14, 52)],
  columns: [title, lines(6, 14, 24), lines(34, 14, 24)],
  'image-left': [title, image(6), lines(34, 14, 24)],
  'image-right': [title, lines(6, 14, 24), image(34)],
};
const TITLE_DRAWINGS = {
  none: [svg`<path class="line" d="M8 32 56 4" />`],
  dark: [
    svg`<rect class="dark" width="64" height="36" />`,
    bar(6, 13, 36, 'on-dark'),
    bar(6, 20, 22, 'on-dark'),
  ],
  light: [bar(6, 13, 36, 'title'), bar(6, 20, 22)],
  picture: [
    bar(6, 13, 24, 'title'),
    bar(6, 20, 16),
    svg`<rect class="image" x="38" width="26" height="36" />`,
  ],
};

function picker<T extends string>(
  name: string,
  label: string,
  options: readonly { value: T; label: string; drawing: unknown }[],
  current: T,
  change: (value: T) => void,
) {
  return html`<fieldset class="layouts">
    <legend>${label}</legend>
    ${options.map(
      (option) =>
        html`<label>
          <input
            type="radio"
            name=${name}
            .checked=${live(option.value === current)}
            @change=${() => change(option.value)}
          />
          <svg viewBox="0 0 64 36" aria-hidden="true">${option.drawing}</svg>
          <span>${option.label}</span>
        </label>`,
    )}
  </fieldset>`;
}

export const pageLayoutPicker = (
  value: PageLayout | undefined,
  change: (value: PageLayout | undefined) => void,
) =>
  picker(
    'page-layout',
    t('layout.page'),
    (['default', ...PAGE_LAYOUTS] as const).map((name) => ({
      value: name,
      label: t(`layout.page.${name}`),
      drawing: PAGE_DRAWINGS[name],
    })),
    value ?? 'default',
    (name) => change(name === 'default' ? undefined : name),
  );

export const titleLayoutPicker = (
  value: TitleLayout | undefined,
  change: (value: TitleLayout | undefined) => void,
) =>
  picker(
    'title-layout',
    t('layout.title'),
    (['none', ...TITLE_LAYOUTS] as const).map((name) => ({
      value: name,
      label: t(`layout.title.${name}`),
      drawing: TITLE_DRAWINGS[name],
    })),
    value ?? 'none',
    (name) => change(name === 'none' ? undefined : name),
  );
