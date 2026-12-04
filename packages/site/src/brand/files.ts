import type { BrandFont } from '@heron/schema';

export type FileProblem = 'type' | 'size' | 'unreadable';
export type FileResult<T> = { ok: true; value: T } | { ok: false; problem: FileProblem };

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
/** Twice the height of the logo on a slide of a 4K screen. */
const LOGO_HEIGHT = 320;
const LOGO_WIDTH = 1280;
const MAX_LOGO = 300_000;
const MAX_FONT = 600_000;

const FONT_TYPES: Record<string, string> = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
};

async function dataUri(content: Blob, type: string): Promise<string> {
  const bytes = new Uint8Array(await content.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${type};base64,${btoa(binary)}`;
}

/** Photos and scans of a logo are often many times larger than any screen needs. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, LOGO_HEIGHT / image.height, LOGO_WIDTH / image.width);
  if (scale === 1 && file.size <= MAX_LOGO) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas'))), 'image/png'),
  );
}

export async function readLogo(file: File): Promise<FileResult<string>> {
  if (!LOGO_TYPES.includes(file.type)) return { ok: false, problem: 'type' };
  try {
    const content = file.type === 'image/svg+xml' ? file : await shrink(file);
    if (content.size > MAX_LOGO) return { ok: false, problem: 'size' };
    return { ok: true, value: await dataUri(content, content.type) };
  } catch {
    return { ok: false, problem: 'unreadable' };
  }
}

export async function readFontFile(file: File): Promise<FileResult<BrandFont>> {
  const extension = file.name.toLowerCase().split('.').at(-1) ?? '';
  const type = FONT_TYPES[extension];
  if (!type) return { ok: false, problem: 'type' };
  if (file.size > MAX_FONT) return { ok: false, problem: 'size' };
  try {
    // The browser checks that it really is a font.
    await new FontFace('heron-check', await file.arrayBuffer()).load();
    const name = file.name.replace(/\.[^.]+$/, '');
    const faces = [{ weight: 400 as const, data: await dataUri(file, type) }];
    return { ok: true, value: { name, faces } };
  } catch {
    return { ok: false, problem: 'unreadable' };
  }
}
