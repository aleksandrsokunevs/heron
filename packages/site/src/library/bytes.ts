export function toDataUri(bytes: Uint8Array, type: string): string {
  const parts: string[] = [];
  // More arguments at once would not fit on the stack.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    parts.push(String.fromCharCode(...bytes.subarray(start, start + 0x8000)));
  }
  return `data:${type};base64,${btoa(parts.join(''))}`;
}

/** UTF-8, or the code page of Latvian Windows that older files and Excel still use. */
export function decodeText(bytes: Uint8Array): string {
  const [first, second] = bytes;
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1257').decode(bytes);
  }
}

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/** An image inside a packed document, or null if browsers cannot show it. */
export function imageData(files: Record<string, Uint8Array>, path: string): string | null {
  const type = IMAGE_TYPES[path.replace(/^.*\./, '').toLowerCase()];
  const bytes = files[path];
  return type && bytes ? toDataUri(bytes, type) : null;
}

/** `../images/a.png` as seen from `OEBPS/text/chapter.xhtml`. */
export function resolvePath(from: string, path: string): string {
  const clean = path.replace(/[?#].*$/, '');
  if (clean.startsWith('/')) return clean.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const part of clean.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}
