import { THINKING_LEVELS } from '@heron/ai';
import { z } from 'zod';

// The site uses these schemas too, and its policy forbids code that is made while it runs.
z.config({ jitless: true });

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
  /** Others can see and use it, but only its owner changes it. */
  shared: z.boolean(),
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
  mine: boolean;
  /** Name of the person who added it. */
  owner: string;
};

export type User = { id: string; name: string; email: string; admin: boolean };

/** `signIn` is false when the site runs for one person, without accounts. */
export type Me = User & { signIn: boolean; unread: number };

/** An account as an administrator sees it: how much there is, but not what is in it. */
export type Account = User & { blocked: boolean; seenAt: string; drafts: number; sources: number };

export const accountChangeSchema = z.strictObject({ blocked: z.boolean() });

/** A lesson in the making may be unfinished, so the server checks only that it looks like one. */
export const draftSchema = z.strictObject({
  /** Who wrote it; someone else may have signed in since the page was opened. */
  owner: z.string(),
  version: z.int().min(0),
  lesson: z.looseObject({ pages: z.array(z.unknown()) }),
});
export const draftId = z.string().regex(/^[0-9a-f]{16}$/);

export type StoredDraft = { id: string; version: number; updatedAt: string; lesson: unknown };

/** The site checks the brand itself before it is used. */
export const brandSchema = z.union([z.null(), z.looseObject({ brandVersion: z.literal(1) })]);

export const FEEDBACK_KINDS = ['bug', 'idea', 'question', 'model'] as const;
export const FEEDBACK_STATUSES = ['new', 'planned', 'done', 'declined'] as const;
/** The page where the person was. Nothing of what was open there is sent. */
export const FEEDBACK_PAGES = [
  'start',
  'edit',
  'library',
  'models',
  'brand',
  'feedback',
  'account',
] as const;

const message = z.string().trim().min(1).max(5000);
export const newFeedbackSchema = z.strictObject({
  kind: z.enum(FEEDBACK_KINDS),
  page: z.enum(FEEDBACK_PAGES),
  text: message,
});
export const feedbackReplySchema = z.strictObject({ text: message });
export const feedbackChangeSchema = z.strictObject({ status: z.enum(FEEDBACK_STATUSES) });

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export type FeedbackPage = (typeof FEEDBACK_PAGES)[number];
export type NewFeedback = z.infer<typeof newFeedbackSchema>;
/** The author is empty if that account is deleted. */
export type FeedbackText = { author: string; mine: boolean; text: string; createdAt: string };
export type Feedback = {
  id: string;
  kind: FeedbackKind;
  status: FeedbackStatus;
  page: FeedbackPage;
  browser: string;
  createdAt: string;
  author: string;
  mine: boolean;
  /** Something has been written or decided since the reader last opened it. */
  unread: boolean;
  messages: FeedbackText[];
};

/** The site and the server check the file itself with the engine of the models. */
export const modelSaveSchema = z.strictObject({
  file: z.looseObject({ format: z.literal('heron-model') }),
  shared: z.boolean().optional(),
});
export const modelChangeSchema = z.strictObject({ shared: z.boolean() });
/** Which models a person wants in the menu of the editor. */
export const modelChoiceSchema = z.strictObject({
  /** Built-in models that are not wanted; new ones appear by themselves. */
  hidden: z.array(z.string().max(40)).max(50),
  /** Models of the library that are wanted; one's own are added when they are made. */
  picked: z.array(z.string().max(40)).max(500),
});

export type ModelChoice = z.infer<typeof modelChoiceSchema>;
export type StoredModel = {
  id: string;
  file: unknown;
  shared: boolean;
  mine: boolean;
  owner: string;
  createdAt: string;
  updatedAt: string;
};
export type ModelLibrary = { models: StoredModel[]; choice: ModelChoice };

/** What a teacher asks for; the limits are those of `DRAFT_LIMITS` in @heron/ai. */
export const draftRequestSchema = z.strictObject({
  topic: z.string().trim().min(1).max(300),
  details: z.string().trim().max(2000).optional(),
  minutes: z.int().min(10).max(240),
});
export type DraftRequestInput = z.infer<typeof draftRequestSchema>;

export const aiSettingsSchema = z.strictObject({
  /** A name of the API, such as `gemini-flash-latest`. */
  model: z
    .string()
    .trim()
    .max(100)
    .regex(/^[a-z0-9][a-z0-9.-]*$/),
  thinking: z.enum(THINKING_LEVELS),
  /** Drafts for each person a day; 0 leaves only copying the prompt. */
  dailyLimit: z.int().min(0).max(1000),
});
export type AiSettings = z.infer<typeof aiSettingsSchema>;

/** What an administrator sees: the settings, and what they are without changes. */
export type AiSettingsView = {
  settings: AiSettings;
  defaults: AiSettings;
  /** Whether the server has a key; it is set only where the server runs. */
  key: boolean;
};

export type AiStatus = {
  /** False when the server has no key: then only copying the prompt works. */
  available: boolean;
  provider: string;
  /** Drafts left for today. */
  remaining: number;
  limit: number;
};

/** A lesson, or what was still wrong with the answer after the AI had tried to correct it. */
export type DraftAnswer =
  { lesson: unknown } | { issues: { path: string; message: string }[]; answer: string };

export type ServerProblem =
  /** The daily limit of AI drafts is used up. */
  | 'limit'
  /** A draft for this person is being made already. */
  | 'busy'
  /** Problems of the AI service, as `AiProblem` names them. */
  | 'quota'
  | 'refused'
  | 'long'
  | 'unavailable'
  | 'type'
  | 'size'
  | 'empty'
  | 'content'
  | 'invalid'
  | 'missing'
  | 'forbidden'
  | 'conflict'
  | 'login'
  | 'failed';

/** Why nobody was signed in; the sign-in page explains it. */
export const LOGIN_PROBLEMS = ['group', 'blocked', 'expired', 'failed'] as const;
export type LoginProblem = (typeof LOGIN_PROBLEMS)[number];
