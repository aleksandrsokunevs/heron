import type { Lesson } from '@heron/schema';

export type Progress = {
  version: 1;
  lessonId: string;
  /** Ids of the opened pages. */
  visited: string[];
  /** Checked quiz answers: block id → index of the chosen option. */
  answers: Record<string, number>;
};

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const emptyProgress = (lessonId: string): Progress => ({
  version: 1,
  lessonId,
  visited: [],
  answers: {},
});

const storageKey = (lessonId: string) => `heron:progress:${lessonId}`;

/**
 * Reads progress from untrusted text. Returns null if it is not progress of this lesson.
 * Pages and answers that the lesson no longer has are dropped.
 */
export function parseProgress(text: string, lesson: Lesson): Progress | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { version, lessonId, visited, answers } = data as Record<string, unknown>;
  if (version !== 1 || lessonId !== lesson.id || !Array.isArray(visited)) return null;
  if (typeof answers !== 'object' || answers === null) return null;

  const progress = emptyProgress(lesson.id);
  for (const page of lesson.pages) {
    if (visited.includes(page.id)) progress.visited.push(page.id);
    for (const block of page.blocks) {
      if (block.type !== 'quiz' || !Object.hasOwn(answers, block.id)) continue;
      const choice = (answers as Record<string, unknown>)[block.id];
      if (typeof choice === 'number' && block.options[choice] !== undefined) {
        progress.answers[block.id] = choice;
      }
    }
  }
  return progress;
}

/** Storage may be missing, full or blocked (private windows, school policies); then it is skipped. */
export function loadProgress(lesson: Lesson, store: () => Store = () => localStorage): Progress {
  try {
    const text = store().getItem(storageKey(lesson.id));
    return (text && parseProgress(text, lesson)) || emptyProgress(lesson.id);
  } catch {
    return emptyProgress(lesson.id);
  }
}

export function saveProgress(progress: Progress, store: () => Store = () => localStorage): boolean {
  try {
    store().setItem(storageKey(progress.lessonId), JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export type Summary = { done: boolean[]; correct: number; questions: number };

/** A page is done when it has been opened and all its questions are answered. */
export function summarize(lesson: Lesson, progress: Progress): Summary {
  const summary: Summary = { done: [], correct: 0, questions: 0 };
  for (const page of lesson.pages) {
    const quizzes = page.blocks.filter((block) => block.type === 'quiz');
    summary.questions += quizzes.length;
    summary.correct += quizzes.filter((q) => progress.answers[q.id] === q.correct).length;
    summary.done.push(
      progress.visited.includes(page.id) && quizzes.every((q) => q.id in progress.answers),
    );
  }
  return summary;
}
