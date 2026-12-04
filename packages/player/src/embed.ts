import type { Brand, Lesson } from '@heron/schema';

/** Image sources from the lesson text mapped to data URIs. */
export type Assets = Record<string, string>;
export type EmbeddedLesson = { lesson: Lesson; assets: Assets };

export const DATA_ELEMENT_ID = 'heron-data';
export const BRAND_ELEMENT_ID = 'heron-brand';

const BRAND = '<!--heron:brand-->';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON that cannot end the surrounding <script> element or open a comment. */
const scriptSafeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Puts the look of a school into a player page, before or after the lesson. */
export function embedBrand(html: string, brand: Brand): string {
  if (!html.includes(BRAND)) throw new Error(`Player template lacks ${BRAND}`);
  const script = `<script type="application/json" id="${BRAND_ELEMENT_ID}">${scriptSafeJson(brand)}</script>`;
  return html.replace(BRAND, () => script);
}

/** Puts a lesson into the player page. */
export function embedLesson(template: string, data: EmbeddedLesson): string {
  const { lesson } = data;
  const head = [
    `<title>${escapeHtml(lesson.title)}</title>`,
    `<meta name="author" content="${escapeHtml(lesson.meta.authors.join(', '))}" />`,
    `<meta name="generator" content="Heron" />`,
  ].join('\n');
  const body = `<script type="application/json" id="${DATA_ELEMENT_ID}">${scriptSafeJson(data)}</script>`;

  // Replacement functions, because "$" in the content must not be treated as a pattern.
  return [
    ['<!--heron:head-->', head],
    ['<!--heron:lesson-->', body],
  ].reduce((html, [marker, content]) => {
    if (!html.includes(marker as string)) throw new Error(`Player template lacks ${marker}`);
    return html.replace(marker as string, () => content as string);
  }, template);
}
