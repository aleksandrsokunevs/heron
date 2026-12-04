// What docx-preview needs of JSZip, made with fflate, so that the site has one way to unpack files.
import { unzipSync } from 'fflate';
import { toDataUri } from './bytes.ts';

type Entry = { async(type: string): Promise<unknown> };

const entry = (bytes: Uint8Array<ArrayBuffer>): Entry => ({
  async: (type) => {
    if (type === 'string') return Promise.resolve(new TextDecoder().decode(bytes));
    if (type === 'blob') return Promise.resolve(new Blob([bytes]));
    if (type === 'base64') return Promise.resolve(toDataUri(bytes, '').replace(/^.*,/, ''));
    return Promise.resolve(type === 'arraybuffer' ? bytes.slice().buffer : bytes);
  },
});

export default {
  async loadAsync(
    input: Blob | ArrayBuffer | Uint8Array,
  ): Promise<{ files: Record<string, Entry> }> {
    const bytes = new Uint8Array(await new Response(input as BodyInit).arrayBuffer());
    const files = Object.entries(unzipSync(bytes)).map(([name, content]) => [name, entry(content)]);
    return { files: Object.fromEntries(files) as Record<string, Entry> };
  },
};
