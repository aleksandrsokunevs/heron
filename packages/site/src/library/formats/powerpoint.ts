import { unzipSync } from 'fflate';
import { imageData, resolvePath } from '../bytes.ts';

export type PresentationSlide = { texts: string[]; images: string[] };

const elements = (root: Document | Element, name: string) => [
  ...root.getElementsByTagNameNS('*', name),
];

/** Text and images of the slides. No open component shows PowerPoint slides as they look. */
export function readPowerPoint(bytes: Uint8Array): PresentationSlide[] {
  const files = unzipSync(bytes);
  const xml = (path: string) =>
    new DOMParser().parseFromString(new TextDecoder().decode(files[path]), 'application/xml');
  /** Other parts of the file by the ids that the given part uses for them. */
  const relations = (path: string) => {
    const file = path.replace(/([^/]+)$/, '_rels/$1.rels');
    if (!files[file]) return new Map<string, string>();
    return new Map(
      elements(xml(file), 'Relationship')
        .filter((relation) => relation.getAttribute('TargetMode') !== 'External')
        .map((relation) => [
          relation.getAttribute('Id') ?? '',
          resolvePath(path, relation.getAttribute('Target') ?? ''),
        ]),
    );
  };

  const main = 'ppt/presentation.xml';
  const parts = relations(main);
  return elements(xml(main), 'sldId').flatMap((reference) => {
    const path = parts.get(reference.getAttribute('r:id') ?? '');
    if (!path || !files[path]) return [];
    const slide = xml(path);
    const media = relations(path);
    const texts = elements(slide, 'p')
      .map((p) =>
        elements(p, 't')
          .map((part) => part.textContent)
          .join('')
          .trim(),
      )
      .filter(Boolean);
    const images = elements(slide, 'blip').flatMap(
      (blip) => imageData(files, media.get(blip.getAttribute('r:embed') ?? '') ?? '') ?? [],
    );
    return [{ texts, images }];
  });
}
