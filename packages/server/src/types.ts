import { z } from 'zod';

/** What a source can be, by its file extension. The type of the file itself is never trusted. */
export const FILE_TYPES = {
  pdf: { kind: 'pdf', mediaType: 'application/pdf' },
  png: { kind: 'image', mediaType: 'image/png' },
  jpg: { kind: 'image', mediaType: 'image/jpeg' },
  jpeg: { kind: 'image', mediaType: 'image/jpeg' },
  webp: { kind: 'image', mediaType: 'image/webp' },
  gif: { kind: 'image', mediaType: 'image/gif' },
  avif: { kind: 'image', mediaType: 'image/avif' },
  svg: { kind: 'image', mediaType: 'image/svg+xml' },
  epub: { kind: 'epub', mediaType: 'application/epub+zip' },
  docx: {
    kind: 'word',
    mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  xlsx: {
    kind: 'excel',
    mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  pptx: {
    kind: 'powerpoint',
    mediaType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  csv: { kind: 'table', mediaType: 'text/csv' },
  md: { kind: 'text', mediaType: 'text/markdown' },
  txt: { kind: 'text', mediaType: 'text/plain' },
} as const;

export type FileExtension = keyof typeof FILE_TYPES;
export type SourceKind = (typeof FILE_TYPES)[FileExtension]['kind'] | 'link';

export const SOURCE_KINDS = [
  ...new Set(Object.values(FILE_TYPES).map((type) => type.kind)),
  'link',
] as const satisfies readonly SourceKind[];

export function extensionOf(name: string): FileExtension | null {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  return extension in FILE_TYPES ? (extension as FileExtension) : null;
}

/** Cloudflare refuses larger requests. */
export const MAX_FILE_SIZE = 95 * 1024 * 1024;

const line = z.string().trim().max(500);

export const webAddress = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value) && URL.canParse(value));

/** What a person writes about a source. Rights may still be unknown, so nothing is required. */
const descriptionSchema = z.strictObject({
  title: line.min(1),
  author: line,
  rightsHolder: line,
  license: line,
  origin: line,
  /** Where it was found; for a link, the link itself. */
  url: z.union([webAddress, z.literal('')]),
  notes: z.string().max(200_000),
  tags: z
    .array(z.string().trim().min(1).max(60))
    .max(50)
    .transform((tags) => [...new Set(tags)]),
});
export const sourceChangeSchema = descriptionSchema.partial();

export const newLinkSchema = z.strictObject({ url: webAddress, title: line.optional() });

export type SourceChange = z.infer<typeof sourceChangeSchema>;

export type Source = z.infer<typeof descriptionSchema> & {
  id: string;
  kind: SourceKind;
  /** Null for a link. */
  file: { name: string; mediaType: string; size: number } | null;
  createdAt: string;
  updatedAt: string;
};

export type ServerProblem =
  'type' | 'size' | 'empty' | 'content' | 'invalid' | 'missing' | 'forbidden' | 'failed';
