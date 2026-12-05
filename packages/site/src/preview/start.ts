import 'katex/dist/katex.min.css';
import '@heron/player/fonts';
import '@heron/player/base.css';
import { applyBrand } from '@heron/player/brand';
import { decodeBase64, pageInit, provideSqlite, type Init } from '@heron/player/sql';
import type { Assets } from '@heron/player/embed';
import { lessonFor, type Brand, type Lesson, type Target } from '@heron/schema';
import { loadBrand } from '../brand-store.ts';
import { loadDraft } from '../drafts.ts';
import { previewAssets } from '../library/images.ts';
import { LESSONS } from '../lessons.ts';
import { openLive } from '../live.ts';
import { t } from '../messages.ts';
import { previewLesson } from './lesson.ts';

/** The same sql.js as in an exported file, loaded only when a block asks for it. */
provideSqlite({
  init: (config) =>
    new Promise<Init>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'templates/sqlite.js';
      script.onload = () => {
        const init = pageInit();
        if (init) resolve(init);
        else reject(new Error('sql.js did not load'));
      };
      script.onerror = reject;
      document.head.append(script);
    }).then((init) => init(config)),
  wasm: async () => {
    const response = await fetch('templates/sqlite.wasm.txt');
    if (!response.ok) throw new Error(String(response.status));
    return decodeBase64(await response.text());
  },
});

/**
 * Shows a finished lesson (`?lesson=`) or a draft (`?draft=`) with the same player that the exported
 * file has. An open editor tells about every change, and so does the page of the brand.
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

  const showLesson = (lesson: Lesson | null) => {
    const visible = lesson !== null && lesson.pages.length > 0;
    if (visible) {
      if (!sample) player.assets = previewAssets(lesson);
      player.lesson = lesson;
      document.title = sample ? lesson.title : t('preview.title', { title: lesson.title });
    }
    (visible ? notice : player).remove();
    document.body.prepend(visible ? player : notice);
  };
  const showDraft = (lesson: Lesson | null) =>
    showLesson(lesson && previewLesson({ id, lesson }, target, embedded));
  const showBrand = (brand: Brand | null) => {
    applyBrand(brand);
    player.brand = brand;
  };

  // What an open window has is newer than the answer of the server, even if it comes first.
  let liveLesson = false;
  let liveBrand = false;
  const live = openLive((message) => {
    if (message.type === 'brand') {
      liveBrand = true;
      showBrand(message.brand);
    } else if (message.type === 'draft' && message.id === id) {
      liveLesson = true;
      showDraft(message.lesson);
    }
  });

  const brand = loadBrand()
    .catch(() => null)
    .then((value) => {
      if (!liveBrand) showBrand(value);
    });
  // With the brand at once, so that the slides do not jump.
  if (sample) {
    const lesson = lessonFor(sample, target);
    // Trying out the brand must not change the progress in the lesson itself.
    const shown = embedded ? { ...lesson, id: `${lesson.id}-preview` } : lesson;
    void brand.then(() => showLesson(shown));
    return;
  }
  live.send({ type: 'ask', id });
  const draft = loadDraft(id).catch(() => null);
  void Promise.all([draft, brand]).then(([value]) => {
    if (!liveLesson) showDraft(value?.lesson ?? null);
  });
}
