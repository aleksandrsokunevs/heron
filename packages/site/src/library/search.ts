import type { SourceKind } from '@heron/server/types';
import type { Source } from './api.ts';

export type Filter = {
  query: string;
  kind: SourceKind | '';
  tag: string;
  /** Only one's own, or only what people share. */
  scope?: 'mine' | 'shared' | '';
};

/** Without diacritics and capitals: "varsts" finds "Vārsts". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const textOf = (source: Source) =>
  plain(
    [
      source.title,
      source.owner,
      source.author,
      source.rightsHolder,
      source.origin,
      source.url,
      source.file?.name ?? '',
      source.notes,
      ...source.tags,
    ].join('\n'),
  );

/** Every word has to be somewhere in the description of the source. */
export function filterSources(
  sources: readonly Source[],
  { query, kind, tag, scope }: Filter,
): Source[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return sources.filter((source) => {
    if ((kind && source.kind !== kind) || (tag && !source.tags.includes(tag))) return false;
    if (scope && !source[scope]) return false;
    const text = words.length > 0 ? textOf(source) : '';
    return words.every((word) => text.includes(word));
  });
}

/** Tags with the number of their sources, in alphabetical order. */
export function countTags(sources: readonly Source[]): [tag: string, count: number][] {
  const counts = new Map<string, number>();
  for (const tag of sources.flatMap((source) => source.tags)) {
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b, 'lv'));
}

/** What has to stand next to the work of someone else: "A. Ozola, CC-BY-4.0, https://…". */
export const creditOf = ({ author, rightsHolder, license, origin, url }: Source): string =>
  [author, rightsHolder === author ? '' : rightsHolder, license, origin, url]
    .filter(Boolean)
    .join(', ');

/** A reference for a list of sources. */
export const referenceOf = (source: Source): string => {
  const credit = creditOf({ ...source, author: '' });
  return [source.author, source.title, credit].filter(Boolean).join('. ');
};
