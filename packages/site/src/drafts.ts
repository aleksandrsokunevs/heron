import type { Lesson } from '@heron/schema';

/** A lesson in the making. It has the shape of a lesson, but fields may still be empty or wrong. */
export type Draft = { id: string; updatedAt: string; lesson: Lesson };

const PREFIX = 'heron:draft:';
export const draftKey = (id: string) => PREFIX + id;

export function newDraftId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function loadDraft(id: string): Draft | null {
  try {
    const data = JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null') as Draft | null;
    return Array.isArray(data?.lesson?.pages) ? { ...data, id } : null;
  } catch {
    return null;
  }
}

/** False if the browser refuses, for example because its storage is full or blocked. */
export function saveDraft(id: string, lesson: Lesson): boolean {
  try {
    const updatedAt = new Date().toISOString();
    localStorage.setItem(draftKey(id), JSON.stringify({ updatedAt, lesson }));
    return true;
  } catch {
    return false;
  }
}

/** Lesson id of the preview, so that trying out a draft never touches real progress. */
export const previewId = (id: string, embedded: boolean) =>
  `draft-${id}${embedded ? '-editor' : ''}`;

export function removeDraft(id: string): void {
  localStorage.removeItem(draftKey(id));
  for (const embedded of [true, false]) {
    for (const kind of ['progress', 'slide']) {
      localStorage.removeItem(`heron:${kind}:${previewId(id, embedded)}`);
    }
  }
}

/** Newest first. */
export function listDrafts(): Draft[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .flatMap((key) => loadDraft(key.slice(PREFIX.length)) ?? [])
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}
