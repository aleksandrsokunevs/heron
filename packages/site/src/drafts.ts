// Drafts are kept by the server. Until it has the last changes, this browser has a copy of them, so
// that nothing is lost when the network or the sign-in is gone.
import type { Lesson } from '@heron/schema';
import { ApiError, get, problemOf, send, type ApiProblem } from './api.ts';
import { openLive, type Live } from './live.ts';
import { t } from './messages.ts';

/** A lesson in the making. It has the shape of a lesson, but fields may still be empty or wrong. */
export type Draft = { id: string; version: number; updatedAt: string; lesson: Lesson };

export function newDraftId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Newest first. */
export const listDrafts = () => get<Draft[]>('drafts');

/** Null if there is no such draft. */
export async function loadDraft(id: string): Promise<Draft | null> {
  try {
    return await get<Draft>(`drafts/${encodeURIComponent(id)}`);
  } catch (error) {
    if (problemOf(error) === 'missing') return null;
    throw error;
  }
}

/**
 * The server refuses if somebody else has signed in by now, for example in another window; their
 * account must not get this draft.
 */
async function saveDraft(
  owner: string,
  id: string,
  version: number,
  lesson: Lesson,
  leaving = false,
) {
  const response = await send('PUT', `drafts/${id}`, { owner, version, lesson }, leaving);
  return ((await response.json()) as { version: number }).version;
}

export async function createDraft(owner: string, lesson: Lesson): Promise<string> {
  const id = newDraftId();
  await saveDraft(owner, id, 0, lesson);
  return id;
}

/** Lesson id of the preview, so that trying out a draft never touches real progress. */
export const previewId = (id: string, embedded: boolean) =>
  `draft-${id}${embedded ? '-editor' : ''}`;

export async function removeDraft(user: string, id: string): Promise<void> {
  await send('DELETE', `drafts/${id}`);
  forget(user, id);
  for (const embedded of [true, false]) {
    for (const kind of ['progress', 'slide']) {
      localStorage.removeItem(`heron:${kind}:${previewId(id, embedded)}`);
    }
  }
}

// --- Changes that the server does not have yet ---

/** `version` is the one that was changed. */
type Unsaved = { version: number; lesson: Lesson };

const unsavedPrefix = (user: string) => `heron:unsaved:${user}:`;

function remember(user: string, id: string, unsaved: Unsaved): void {
  try {
    localStorage.setItem(unsavedPrefix(user) + id, JSON.stringify(unsaved));
  } catch {
    // Without this copy the server still gets the changes, only not if the network is gone.
  }
}
function forget(user: string, id: string): void {
  localStorage.removeItem(unsavedPrefix(user) + id);
}
function recall(user: string, id: string): Unsaved | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(unsavedPrefix(user) + id) ?? 'null',
    ) as Unsaved | null;
    return Array.isArray(value?.lesson?.pages) ? value : null;
  } catch {
    return null;
  }
}

const same = (a: Lesson, b: Lesson) => JSON.stringify(a) === JSON.stringify(b);
const asCopy = (lesson: Lesson): Lesson => ({
  ...lesson,
  title: t('edit.copyTitle', { title: lesson.title || t('untitled') }),
});

/**
 * Saves the lesson under the version it was made from. If the draft has been changed elsewhere in
 * the meantime, both are kept: this one becomes a new draft.
 */
async function saveOrCopy(
  owner: string,
  id: string,
  { version, lesson }: Unsaved,
  leaving = false,
) {
  try {
    return { id, lesson, version: await saveDraft(owner, id, version, lesson, leaving) };
  } catch (error) {
    if (!['conflict', 'missing'].includes(problemOf(error))) throw error;
    const stored = await loadDraft(id);
    // It was saved, but the answer never came, for example because the page was closed.
    if (stored && same(stored.lesson, lesson)) return { id, lesson, version: stored.version };
    const copy = asCopy(lesson);
    return { id: await createDraft(owner, copy), lesson: copy, version: 1 };
  }
}

const lockName = (id: string) => `heron:draft:${id}`;

/** Sends what earlier pages of this browser could not. Drafts that are open now are left alone. */
export async function saveForgotten(user: string): Promise<void> {
  const prefix = unsavedPrefix(user);
  const ids = Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));
  for (const id of ids) {
    try {
      // A page that is just closing needs a moment to let go.
      const signal = AbortSignal.timeout(1000);
      await navigator.locks.request(lockName(id), { signal }, async () => {
        const unsaved = recall(user, id);
        if (unsaved) await saveOrCopy(user, id, unsaved);
        forget(user, id);
      });
    } catch {
      // The copy stays for the next time.
    }
  }
}

export type SaveState = 'saved' | 'saving' | ApiProblem;

/** The previews follow after this pause in typing. */
const SHOW_DELAY = 250;
const SEND_DELAY = 800;
const RETRY_DELAY = 5000;

/** An open draft: shows every change to the previews at once and sends it to the server soon. */
export class OpenDraft {
  id: string;
  lesson: Lesson;
  /** Called when the state has changed, or the lesson by something else than `change`. */
  onUpdate: (state: SaveState, replaced: 'elsewhere' | 'copied' | null) => void = () => {};

  private readonly user: string;
  private version: number;
  /** True if the server does not have the lesson as it is now. */
  private dirty = false;
  private sending = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private showTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly live: Live;
  private release: () => void = () => {};

  private constructor(user: string, { id, version, lesson }: Draft) {
    this.user = user;
    this.id = id;
    this.version = version;
    this.lesson = lesson;
    this.live = openLive((message) => {
      if (message.type === 'brand' || message.id !== this.id) return;
      if (message.type === 'ask') this.show();
      else if (message.version !== undefined && message.version > this.version && !this.dirty) {
        this.version = message.version;
        this.lesson = message.lesson;
        this.onUpdate('saved', 'elsewhere');
      }
    });
    this.lock();
  }

  /** Null if there is no such draft. */
  static async open(user: string, id: string): Promise<OpenDraft | null> {
    const [draft, unsaved] = [await loadDraft(id), recall(user, id)];
    if (!draft) return null;
    const open = new OpenDraft(user, draft);
    if (unsaved && !same(unsaved.lesson, draft.lesson)) {
      open.version = unsaved.version;
      open.change(unsaved.lesson);
    } else forget(user, id);
    return open;
  }

  private lock(): void {
    this.release();
    void navigator.locks.request(
      lockName(this.id),
      { mode: 'shared' },
      () => new Promise<void>((resolve) => (this.release = resolve)),
    );
  }

  private show(version?: number): void {
    const { id, lesson } = this;
    this.live.send({ type: 'draft', id, lesson, ...(version !== undefined && { version }) });
  }

  /** `typing` means that more will follow at once. */
  change(lesson: Lesson, typing = false): void {
    this.lesson = lesson;
    this.dirty = true;
    clearTimeout(this.showTimer);
    this.showTimer = setTimeout(() => this.flush(), SHOW_DELAY);
    if (!typing) this.flush();
    if (!this.sending) this.onUpdate('saving', null);
    this.timer ??= setTimeout(() => void this.send(), SEND_DELAY);
  }

  private flush(): void {
    if (this.showTimer === undefined) return;
    clearTimeout(this.showTimer);
    this.showTimer = undefined;
    remember(this.user, this.id, { version: this.version, lesson: this.lesson });
    this.show();
  }

  async send(leaving = false): Promise<void> {
    this.flush();
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.sending || !this.dirty) return;
    const { id, version, lesson } = this;
    this.sending = true;
    try {
      const saved = await saveOrCopy(this.user, id, { version, lesson }, leaving);
      const copied = saved.id !== id;
      this.version = saved.version;
      this.dirty = this.lesson !== lesson;
      forget(this.user, id);
      if (copied) {
        this.id = saved.id;
        this.lesson = this.dirty ? asCopy(this.lesson) : saved.lesson;
        this.lock();
      }
      if (this.dirty) {
        remember(this.user, this.id, { version: this.version, lesson: this.lesson });
        this.timer ??= setTimeout(() => void this.send(), SEND_DELAY);
      } else this.show(this.version);
      this.onUpdate(this.dirty ? 'saving' : 'saved', copied ? 'copied' : null);
    } catch (error) {
      this.onUpdate(problemOf(error), null);
      this.timer ??= setTimeout(() => void this.send(), RETRY_DELAY);
    } finally {
      this.sending = false;
    }
  }

  close(): void {
    void this.send(true);
    clearTimeout(this.timer);
    this.live.close();
    this.release();
  }
}

// --- Drafts from before accounts ---

const OLD_PREFIX = 'heron:draft:';

export type OldDraft = { id: string; lesson: Lesson };

/** Drafts that this browser kept itself before there were accounts. */
export function oldDrafts(): OldDraft[] {
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(OLD_PREFIX))
    .flatMap((key) => {
      try {
        const { lesson } = JSON.parse(localStorage.getItem(key) ?? '{}') as { lesson: Lesson };
        return Array.isArray(lesson?.pages) ? [{ id: key.slice(OLD_PREFIX.length), lesson }] : [];
      } catch {
        return [];
      }
    });
}

/** Moves them into the account. Rejects at the first one that the server does not take. */
export async function moveOldDrafts(owner: string): Promise<void> {
  for (const { id, lesson } of oldDrafts()) {
    try {
      await saveDraft(owner, id, 0, lesson);
    } catch (error) {
      // Moved already, but the answer never came.
      const moved = error instanceof ApiError && error.problem === 'conflict';
      const stored = moved ? await loadDraft(id) : null;
      if (!stored || !same(stored.lesson, lesson)) {
        if (!moved) throw error;
        await createDraft(owner, asCopy(lesson));
      }
    }
    localStorage.removeItem(OLD_PREFIX + id);
  }
}
