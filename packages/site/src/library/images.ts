// Images of lessons that are kept in the library. A draft only names them, as `source:<id>.<type>`;
// files that leave the site carry the images themselves.
import type { Assets } from '@heron/player/embed';
import { imagesOf, replaceImages } from '@heron/player/images';
import type { Lesson } from '@heron/schema';
import { ApiError, fileAddress, loadFile, problemOf, uploadFile, type Source } from './api.ts';
import { toDataUri } from './bytes.ts';

export const sourceAddress = ({ id, file }: Source): string =>
  `source:${id}.${file?.name.replace(/^.*\./, '').toLowerCase() ?? ''}`;

const sourceId = (src: string) => /^source:(\w+)\./.exec(src)?.[1];

/** Address for this site; its end tells the player that a drawing may be enlarged. */
export const siteAddress = (src: string): string => {
  const id = sourceId(src);
  return id ? `${fileAddress(id)}${src.endsWith('.svg') ? '#.svg' : ''}` : src;
};

const addresses = (lesson: Lesson) => [...new Set(imagesOf(lesson).map(({ src }) => src))];

export const previewAssets = (lesson: Lesson): Assets =>
  Object.fromEntries(addresses(lesson).map((src) => [src, siteAddress(src)]));

/** More pixels than a slide has on a large screen only make the file larger. */
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1440;
const MAX_SIZE = 400_000;

async function shrink(file: Blob): Promise<Blob> {
  // Drawings have no pixels, and an animation would lose all pictures but the first.
  if (/svg|gif/.test(file.type)) return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / image.width, MAX_HEIGHT / image.height);
  if (scale === 1 && file.size <= MAX_SIZE) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.86),
  );
  return small && small.size < file.size ? small : file;
}

export class ImageError extends Error {
  readonly src: string;
  readonly problem: ReturnType<typeof problemOf>;
  constructor(src: string, error: unknown) {
    super(src);
    this.src = src;
    this.problem = problemOf(error);
  }
}

/** The content of a source never changes, so each image is prepared once. */
const prepared = new Map<string, Promise<string>>();

async function prepare(src: string, id: string): Promise<string> {
  try {
    const file = await shrink(await loadFile(id));
    return toDataUri(new Uint8Array(await file.arrayBuffer()), file.type);
  } catch (error) {
    prepared.delete(src);
    throw new ImageError(src, error);
  }
}

/** Images of the library as data, for a file that has to work without the site. */
export async function embeddedAssets(lesson: Lesson): Promise<Assets> {
  const entries = addresses(lesson).flatMap((src) => {
    const id = sourceId(src);
    if (!id) return [];
    const data = prepared.get(src) ?? prepare(src, id);
    prepared.set(src, data);
    return [data.then((value) => [src, value] as const)];
  });
  return Object.fromEntries(await Promise.all(entries));
}

/** The lesson with its images inside, so that it can be opened on another computer. */
export async function withImages(lesson: Lesson): Promise<Lesson> {
  const assets = await embeddedAssets(lesson);
  return replaceImages(lesson, (src) => assets[src] ?? src);
}

/**
 * The other way round: images that came with a file are put into the library, because the storage
 * of a browser has no room for them. Without the server they stay where they are.
 */
export async function storeImages(lesson: Lesson): Promise<Lesson> {
  const stored = new Map<string, string>();
  for (const src of addresses(lesson)) {
    const [, type, data] = /^data:image\/([a-z+]+);base64,(.+)$/s.exec(src) ?? [];
    if (!type || !data) continue;
    const extension = type === 'svg+xml' ? 'svg' : type;
    try {
      const bytes = Uint8Array.from(atob(data), (sign) => sign.charCodeAt(0));
      const name = `${lesson.id || 'nodarbiba'}-${stored.size + 1}.${extension}`;
      const { source } = await uploadFile(new Blob([bytes]), name);
      stored.set(src, sourceAddress(source));
    } catch (error) {
      if (error instanceof ApiError && error.problem === 'offline') break;
    }
  }
  return replaceImages(lesson, (src) => stored.get(src) ?? src);
}
