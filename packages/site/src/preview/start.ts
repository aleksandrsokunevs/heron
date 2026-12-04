import 'katex/dist/katex.min.css';
import '@heron/player/base.css';
import type { Lesson, Target } from '@heron/schema';
import { draftKey, loadDraft } from '../drafts.ts';
import { t } from '../messages.ts';
import { previewLesson } from './lesson.ts';

/**
 * Shows a draft of this browser with the same player that the exported file has. The editor only
 * saves the draft; the storage event then updates every open preview.
 */
export function startPreview(
  Player: new () => HTMLElement & { lesson: Lesson | null },
  target: Target,
): void {
  const parameters = new URLSearchParams(location.search);
  const id = parameters.get('draft') ?? '';
  const embedded = parameters.has('embedded');
  const player = new Player();
  const notice = document.createElement('p');
  notice.className = 'fatal';
  notice.textContent = t('preview.empty');

  const show = () => {
    const draft = loadDraft(id);
    const lesson = draft && previewLesson(draft, target, embedded);
    const visible = lesson !== null && lesson.pages.length > 0;
    if (visible) {
      player.lesson = lesson;
      document.title = t('preview.title', { title: lesson.title });
    }
    (visible ? notice : player).remove();
    document.body.prepend(visible ? player : notice);
  };
  window.addEventListener('storage', (event) => {
    if (event.key === draftKey(id)) show();
  });
  show();
}
