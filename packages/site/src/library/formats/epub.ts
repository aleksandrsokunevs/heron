import { unzipSync } from 'fflate';
import { imageData, resolvePath } from '../bytes.ts';

export type Book = {
  /** Empty where the table of contents says nothing. */
  chapters: { path: string; title: string }[];
  /** A whole page for a sandboxed frame. */
  render(chapter: number): string;
};

const parse = (text: string, type: DOMParserSupportedType) =>
  new DOMParser().parseFromString(text, type);
const elements = (root: Document | Element, name: string) => [
  ...root.getElementsByTagNameNS('*', name),
];

export function openEpub(bytes: Uint8Array): Book {
  const files = unzipSync(bytes);
  const text = (path: string) => new TextDecoder().decode(files[path]);
  const xml = (path: string) => parse(text(path), 'application/xml');

  const packagePath = elements(xml('META-INF/container.xml'), 'rootfile')[0]?.getAttribute(
    'full-path',
  );
  if (!packagePath) throw new Error('EPUB without a package');
  const book = xml(packagePath);
  const items = new Map(
    elements(book, 'item').map((item) => [
      item.getAttribute('id') ?? '',
      {
        path: resolvePath(packagePath, decodeURIComponent(item.getAttribute('href') ?? '')),
        type: item.getAttribute('media-type') ?? '',
        properties: item.getAttribute('properties') ?? '',
      },
    ]),
  );

  const titles = new Map<string, string>();
  const name = (from: string, href: string | null, title: string | null | undefined) => {
    const path = resolvePath(from, decodeURIComponent(href ?? ''));
    const clean = (title ?? '').replace(/\s+/g, ' ').trim();
    if (clean && !titles.has(path)) titles.set(path, clean);
  };
  for (const { path, type, properties } of items.values()) {
    if (!files[path]) continue;
    if (properties.split(' ').includes('nav')) {
      const list = elements(xml(path), 'nav')[0];
      if (list)
        for (const a of elements(list, 'a')) name(path, a.getAttribute('href'), a.textContent);
    } else if (type === 'application/x-dtbncx+xml') {
      for (const point of elements(xml(path), 'navPoint')) {
        const target = elements(point, 'content')[0]?.getAttribute('src') ?? null;
        name(path, target, elements(point, 'text')[0]?.textContent);
      }
    }
  }

  const chapters = elements(book, 'itemref').flatMap((reference) => {
    const path = items.get(reference.getAttribute('idref') ?? '')?.path;
    return path && files[path] ? [{ path, title: titles.get(path) ?? '' }] : [];
  });

  /** Files of the book are not on the site, so nothing may ask for them. */
  const style = (css: string) =>
    css
      .replace(/@import[^;]+;/gi, '')
      .replace(/url\([^)]*\)/gi, 'none')
      .replace(/<\//g, '');

  return {
    chapters,
    render(index) {
      const path = chapters[index]?.path ?? '';
      const page = parse(text(path), 'text/html');
      const styles = [...page.querySelectorAll('link[rel~=stylesheet]')].map((link) =>
        text(resolvePath(path, decodeURIComponent(link.getAttribute('href') ?? ''))),
      );
      styles.push(...[...page.querySelectorAll('style')].map((s) => s.textContent));
      // The frame cannot run scripts; this only removes what would be left without effect.
      for (const element of page.body.querySelectorAll(
        'script, style, link, iframe, object, embed, form, base, meta, audio, video, source',
      )) {
        element.remove();
      }
      for (const image of page.body.querySelectorAll('img, image')) {
        for (const attribute of ['src', 'href', 'xlink:href', 'srcset']) {
          const address = image.getAttribute(attribute);
          if (address === null) continue;
          const data = imageData(files, resolvePath(path, decodeURIComponent(address)));
          if (data && attribute !== 'srcset') image.setAttribute(attribute, data);
          else image.removeAttribute(attribute);
        }
      }
      for (const element of page.body.querySelectorAll('*')) {
        for (const name of element.getAttributeNames()) {
          if (/^on/i.test(name)) element.removeAttribute(name);
        }
      }
      for (const element of page.body.querySelectorAll('[style]')) {
        element.setAttribute('style', style(element.getAttribute('style') ?? ''));
      }
      for (const link of page.body.querySelectorAll('a[href]')) {
        if (!link.getAttribute('href')?.startsWith('#')) link.removeAttribute('href');
      }
      return `<!doctype html><meta charset="utf-8"><style>
        body { max-width: 42em; margin: 0 auto; padding: 1.5rem; font: 1.05rem/1.6 Georgia, serif }
        img, svg { max-width: 100%; height: auto }
        ${styles.map(style).join('\n')}</style>${page.body.innerHTML}`;
    },
  };
}
