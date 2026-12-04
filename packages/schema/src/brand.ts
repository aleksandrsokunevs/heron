import { z } from 'zod';
import { t } from './messages.ts';
import { describeIssues, type LessonIssue } from './validate.ts';

// The look of a school. It is not a part of a lesson: one brand is put on every exported file, and
// the same lesson can be given to another school. Colours and data are checked strictly, because
// they end up in the stylesheet of the page.
const color = z.string().regex(/^#[0-9a-f]{6}$/i, t('color'));
const dataUri = (types: string) => new RegExp(`^data:(?:${types});base64,[A-Za-z0-9+/]+=*$`);

const fontFaceSchema = z.strictObject({
  weight: z.union([z.literal(400), z.literal(700)]),
  data: z.string().regex(dataUri('font/woff2|font/woff|font/ttf|font/otf'), t('fontData')),
  unicodeRange: z
    .string()
    .regex(/^[U+0-9A-F?, -]+$/i, t('invalid'))
    .optional(),
});

export const brandFontSchema = z.strictObject({
  /** Shown to the author; the page uses its own family names. */
  name: z.string(),
  /** Copyright of the font, kept with it in every file. */
  notice: z.string().optional(),
  faces: z.array(fontFaceSchema).min(1),
});

export const brandSchema = z.strictObject({
  brandVersion: z.literal(1),
  /** Name of the school: text of the logo, or instead of it. */
  name: z.string(),
  logo: z
    .string()
    .regex(dataUri('image/png|image/jpeg|image/webp|image/svg\\+xml'), t('logoData'))
    .optional(),
  colors: z.strictObject({
    /** Buttons, links and the stripe at the top. */
    primary: color.optional(),
    heading: color.optional(),
  }),
  fonts: z.strictObject({
    body: brandFontSchema.optional(),
    /** Default: the same as `body`. */
    heading: brandFontSchema.optional(),
  }),
});

export type Brand = z.infer<typeof brandSchema>;
export type BrandFont = z.infer<typeof brandFontSchema>;

export type BrandResult = { ok: true; brand: Brand } | { ok: false; issues: LessonIssue[] };

export function validateBrand(input: unknown): BrandResult {
  const result = brandSchema.safeParse(input);
  if (result.success) return { ok: true, brand: result.data };
  return { ok: false, issues: describeIssues(result.error, input) };
}
