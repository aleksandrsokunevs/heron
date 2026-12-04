import 'katex/dist/katex.min.css';
import '@heron/player/fonts';
import '@heron/player/base.css';
import { applyBrand } from '@heron/player/brand';
import type { Assets } from '@heron/player/embed';
import { lessonFor, type Brand, type Lesson, type Target } from '@heron/schema';
import { BRAND_KEY, loadBrand } from '../brand-store.ts';
import { draftKey, loadDraft } from '../drafts.ts';
import { previewAssets } from '../library/images.ts';
import { LESSONS } from '../lessons.ts';
import { t } from '../messages.ts';
import { previewLesson } from './lesson.ts';

/**
 * Shows a finished lesson (`?lesson=`) or a draft of this browser (`?draft=`) with the same player
 * that the exported file has. The editor only saves the draft; the storage event then updates every
 * open preview. The same happens with the brand.
 */
export function startPreview(
  Player: new () => HTMLElement & { lesson: Lesson | null; assets: Assets; brand: Brand | null },
  target: Target,
): void {
  const parameters = new URLSearchParams(location.search);
  const id = parameters.get('draft') ?? '';
  const sample = LESSONS.find((lesson) => lesson.id === parameters.get('lesson'));
  const embedded = parameters.has('embedded');
  const player = new Player();
  const notice = document.createElement('p');
  notice.className = 'fatal';
  notice.textContent = t('preview.empty');

  const currentLesson = (): Lesson | null => {
    if (sample) {
      const lesson = lessonFor(sample, target);
      // Trying out the brand must not change the progress in the lesson itself.
      return embedded ? { ...lesson, id: `${lesson.id}-preview` } : lesson;
    }
    const draft = loadDraft(id);
    return draft && previewLesson(draft, target, embedded);
  };
  const showLesson = () => {
    const lesson = currentLesson();
    const visible = lesson !== null && lesson.pages.length > 0;
    if (visible) {
      if (!sample) player.assets = previewAssets(lesson);
      player.lesson = lesson;
      document.title = sample ? lesson.title : t('preview.title', { title: lesson.title });
    }
    (visible ? notice : player).remove();
    document.body.prepend(visible ? player : notice);
  };
  const showBrand = () => {
    const brand = loadBrand();
    applyBrand(brand);
    player.brand = brand;
  };
  window.addEventListener('storage', (event) => {
    if (event.key === draftKey(id)) showLesson();
    if (event.key === BRAND_KEY) showBrand();
  });
  showBrand();
  showLesson();
}
