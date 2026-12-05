import { expect, type Page } from '@playwright/test';

/**
 * A small accessibility check without extra dependencies: contrast of the visible text (WCAG AA),
 * one `h1`, names for buttons, links and fields, `alt` for images and names for several `nav`.
 * With a modal dialog open only the dialog is checked, because the rest of the page is inert.
 */
export async function expectAccessible(page: Page, what: string) {
  const problems = await page.evaluate(() => {
    type Rgba = [number, number, number, number];
    const found: string[] = [];

    const parse = (text: string): Rgba | null => {
      const srgb = text.match(/^color\(srgb ([^)]+)\)/);
      if (srgb) {
        const [r, g, b, , a] = (srgb[1] as string).split(/[\s/]+/).map(Number);
        return [
          (r ?? 0) * 255,
          (g ?? 0) * 255,
          (b ?? 0) * 255,
          Number.isNaN(a) || a === undefined ? 1 : a,
        ];
      }
      const rgb = text.match(/^rgba?\(([^)]+)\)/);
      if (!rgb) return null;
      const [r, g, b, a] = (rgb[1] as string)
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
      return [r ?? 0, g ?? 0, b ?? 0, a ?? 1];
    };
    const over = (top: Rgba, below: Rgba): Rgba => {
      const a = top[3];
      return [0, 1, 2]
        .map((i) => (top[i] as number) * a + (below[i] as number) * (1 - a))
        .concat(1) as Rgba;
    };
    const luminance = (c: Rgba) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: Rgba, b: Rgba) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
      return (hi + 0.05) / (lo + 0.05);
    };
    /** The colour behind an element: its own and its parents' backgrounds, laid over white. */
    const background = (element: Element): Rgba | null => {
      const layers: Rgba[] = [];
      for (let e: Element | null = element; e; e = e.parentElement) {
        const style = getComputedStyle(e);
        // Text on a picture cannot be measured here.
        if (style.backgroundImage !== 'none' && !style.backgroundImage.startsWith('linear'))
          return null;
        const color = parse(style.backgroundColor);
        if (color && color[3] > 0) {
          layers.push(color);
          if (color[3] >= 1) break;
        }
      }
      return layers.reduceRight<Rgba>((below, top) => over(top, below), [255, 255, 255, 1]);
    };
    const name = (e: Element) => {
      const tag = e.tagName.toLowerCase();
      const text = (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return `${tag}${e.className && typeof e.className === 'string' ? `.${e.className.split(' ')[0]}` : ''} "${text}"`;
    };
    const visible = (e: Element) =>
      e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !e.closest('[aria-hidden="true"]');

    const dialog = document.querySelector('dialog[open]');
    const root: ParentNode = dialog && dialog.matches(':modal') ? dialog : document;
    const all = [...root.querySelectorAll('*')].filter(visible);

    for (const e of all) {
      const own = [...e.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
      );
      if (!own || (e as HTMLButtonElement).disabled || e.closest(':disabled')) continue;
      const style = getComputedStyle(e);
      const color = parse(style.color);
      const behind = background(e);
      if (!color || !behind) continue;
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const value = ratio(over(color, behind), behind);
      if (value < (large ? 3 : 4.5)) found.push(`contrast ${value.toFixed(2)}: ${name(e)}`);
    }

    if (root === document) {
      const headings = [...document.querySelectorAll('h1')].filter(visible);
      if (headings.length !== 1) found.push(`h1: ${headings.length}`);
      const navs = [...document.querySelectorAll('nav')].filter(visible);
      if (navs.length > 1) {
        for (const nav of navs) {
          if (!nav.getAttribute('aria-label') && !nav.getAttribute('aria-labelledby')) {
            found.push(`nav without a name: ${name(nav)}`);
          }
        }
      }
    }
    for (const e of all.filter((e) => e.matches('button, a[href], [role=button]'))) {
      const labelled =
        e.getAttribute('aria-label') ||
        e.getAttribute('aria-labelledby') ||
        e.getAttribute('title') ||
        (e.textContent ?? '').trim() ||
        e.querySelector('img[alt]:not([alt=""])');
      if (!labelled) found.push(`no name: ${name(e)}`);
    }
    for (const e of root.querySelectorAll('input:not([type=hidden]), select, textarea')) {
      const field = e as HTMLInputElement;
      if (field.type !== 'file' && !visible(field)) continue;
      const labelled =
        (field.labels?.length ?? 0) > 0 ||
        field.getAttribute('aria-label') ||
        field.getAttribute('aria-labelledby') ||
        field.getAttribute('title');
      if (!labelled) found.push(`field without a label: ${name(field)} ${field.type}`);
    }
    for (const img of all.filter((e) => e.matches('img:not([alt])'))) {
      found.push(`img without alt: ${(img as HTMLImageElement).src.slice(-40)}`);
    }
    return found;
  });
  expect(problems, what).toEqual([]);
}
