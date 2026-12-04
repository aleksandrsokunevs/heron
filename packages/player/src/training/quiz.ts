import type { BlockOf } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { t as common } from '../messages.ts';
import { t } from './messages.ts';

export type QuizAnswerEvent = CustomEvent<{ id: string; choice: number | null }>;

/** Multiple-choice question. Emits `heron-answer`; the player stores the answer. */
export class HeronQuiz extends LitElement {
  static override properties = {
    block: { attribute: false },
    answer: { attribute: false },
    choice: { state: true },
  };

  declare block: BlockOf<'quiz'>;
  /** Checked answer, or null while the question is open. */
  declare answer: number | null;
  declare private choice: number | null;

  constructor() {
    super();
    this.answer = null;
    this.choice = null;
  }

  protected override createRenderRoot() {
    return this;
  }

  private emit(choice: number | null): void {
    this.dispatchEvent(
      new CustomEvent('heron-answer', { detail: { id: this.block.id, choice }, bubbles: true }),
    );
  }

  private submit(event: Event): void {
    event.preventDefault();
    if (this.choice !== null) this.emit(this.choice);
  }

  private retry(): void {
    this.choice = null;
    this.emit(null);
  }

  protected override render() {
    const { block, answer } = this;
    const checked = answer !== null;
    const selected = answer ?? this.choice;
    const right = answer === block.correct;
    const mark = (index: number) => {
      if (!checked) return nothing;
      if (index === block.correct) return 'correct';
      return index === answer ? 'wrong' : nothing;
    };
    return html`<form class="quiz" @submit=${(e: Event) => this.submit(e)}>
      <fieldset ?disabled=${checked}>
        <legend><span>${common('quiz.label')}</span> ${block.question}</legend>
        ${block.options.map(
          (option, index) =>
            html`<label data-mark=${mark(index)}>
              <input
                type="radio"
                name=${block.id}
                .checked=${selected === index}
                @change=${() => (this.choice = index)}
              />
              <span>${option}</span>
            </label>`,
        )}
      </fieldset>
      <div class="result" role="status">
        ${
          checked
            ? html`<p class=${right ? 'right' : 'not-right'}>
                <strong>${right ? t('quiz.correct') : t('quiz.wrong')}</strong> ${block.explanation}
              </p>`
            : nothing
        }
      </div>
      ${
        checked
          ? html`<button type="button" @click=${() => this.retry()}>${t('quiz.retry')}</button>`
          : html`<button type="submit" class="primary" ?disabled=${this.choice === null}>
              ${t('quiz.check')}
            </button>`
      }
    </form>`;
  }
}

customElements.define('heron-quiz', HeronQuiz);

declare global {
  interface HTMLElementTagNameMap {
    'heron-quiz': HeronQuiz;
  }
}
