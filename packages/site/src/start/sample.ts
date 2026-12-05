import { lessonFor, slidesOf, TARGETS, type Lesson, type Target } from '@heron/schema';
import { html } from 'lit';
import { t } from '../messages.ts';

export type SampleActions = {
  start: (lesson: Lesson) => void;
  download: (lesson: Lesson, target: Target) => void;
};

/** A finished lesson to start from: the same card in the dialog and on an empty page. */
export function renderSample(lesson: Lesson, actions: SampleActions) {
  const questions = lesson.pages.flatMap((p) => p.blocks).filter((b) => b.type === 'quiz').length;
  const titleId = `sample-${lesson.id}`;
  const file = (target: Target) => {
    const names = { title: lesson.title, kind: t(`start.${target}`) };
    return html`<li>
      <span>${t(`start.${target}`)}</span>
      <a
        href=${`preview-${target}.html?lesson=${lesson.id}`}
        target="_blank"
        aria-label=${t('start.openNamed', names)}
        >${t('start.open')}</a
      >
      <button
        type="button"
        class="link"
        aria-label=${t('start.downloadNamed', names)}
        @click=${() => actions.download(lesson, target)}
      >
        ${t('start.download')}
      </button>
    </li>`;
  };
  return html`<article class="sample">
    <h3 id=${titleId}>${lesson.title}</h3>
    <p class="facts">
      ${t('start.facts', {
        pages: lessonFor(lesson, 'training').pages.length,
        slides: slidesOf(lessonFor(lesson, 'presentation')).length,
        questions,
      })}
    </p>
    <button
      type="button"
      class="primary"
      aria-describedby=${titleId}
      @click=${() => actions.start(lesson)}
    >
      ${t('start.from')}
    </button>
    <ul class="sample-files">
      ${TARGETS.map(file)}
    </ul>
  </article>`;
}
