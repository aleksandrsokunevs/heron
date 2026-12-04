import type { BlockOf } from '@heron/schema';
import { html } from 'lit';
import { t as common } from '../messages.ts';
import { t } from './messages.ts';

const letter = (index: number) => String.fromCharCode(65 + index);

/**
 * A question for the whole class: nothing is chosen or stored. The explanation keeps its place
 * while hidden, so the slide does not move when the answer is shown.
 */
export function renderClassQuiz(block: BlockOf<'quiz'>, revealed: boolean, onToggle: () => void) {
  return html`<div class="class-quiz ${revealed ? 'revealed' : ''}">
    <p class="question"><span>${common('quiz.label')}</span> ${block.question}</p>
    <ol>
      ${block.options.map((option, index) => {
        const correct = revealed && index === block.correct;
        return html`<li class=${correct ? 'correct' : ''}>
          <b>${letter(index)}</b> <span>${option}</span>
          ${correct ? html`<i role="img" aria-label=${t('quiz.correct')}>✓</i>` : ''}
        </li>`;
      })}
    </ol>
    <div class="answer">
      <button type="button" class=${revealed ? '' : 'primary'} @click=${onToggle}>
        ${revealed ? t('quiz.hide') : t('quiz.show')}
      </button>
      <p class="explanation" aria-hidden=${String(!revealed)}>${block.explanation}</p>
    </div>
  </div>`;
}
