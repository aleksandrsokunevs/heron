import type { Block, BlockOf } from '@heron/schema';
import { html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { withField } from '../edit.ts';
import '../library/image-field.ts';
import type { ImageEvent } from '../library/image-field.ts';
import { t } from '../messages.ts';
import { renderModelForm } from './model-forms.ts';
import type { FormulaChangeEvent } from '../rich/formula-input.ts';
import '../rich/rich-text.ts';
import type { RichTextEvent } from '../rich/rich-text.ts';

/** `field` names what was changed, so that typing in one field is undone in one step. */
export type Change<T> = (value: T, field: string) => void;

const valueOf = (event: Event) =>
  (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;

const letter = (index: number) => String.fromCharCode(65 + index);

export function textField(
  label: string,
  value: string,
  change: (value: string) => void,
  hint = '',
) {
  return html`<label class="field">
    <span>${label}</span>
    <input type="text" .value=${live(value)} @input=${(e: Event) => change(valueOf(e))} />
    ${hint ? html`<small>${hint}</small>` : nothing}
  </label>`;
}

export function textArea(label: string, value: string, change: (value: string) => void, hint = '') {
  return html`<label class="field">
    <span>${label}</span>
    <textarea rows="2" .value=${live(value)} @input=${(e: Event) => change(valueOf(e))}></textarea>
    ${hint ? html`<small>${hint}</small>` : nothing}
  </label>`;
}

export function renderBlockForm(block: Block, change: Change<Block>) {
  switch (block.type) {
    case 'text':
    case 'teacherNote':
      return html`<heron-rich-text
        .value=${block.markdown}
        .label=${t('field.markdown')}
        @heron-text=${(e: RichTextEvent) => change({ ...block, markdown: e.detail }, 'markdown')}
      ></heron-rich-text>`;
    case 'formula':
      return html`<heron-formula
        .latex=${block.latex}
        .label=${t('field.latex')}
        @heron-formula=${(e: FormulaChangeEvent) => change({ ...block, latex: e.detail }, 'latex')}
      ></heron-formula>`;
    case 'image':
      return html`<heron-image-field
          .src=${block.src}
          @heron-image=${({ detail }: ImageEvent) =>
            change(
              withField(
                { ...block, src: detail.src, alt: block.alt || detail.title },
                'credit',
                detail.credit || undefined,
              ),
              // Every choice is a step of its own for "undo".
              `src-${detail.src}`,
            )}
        ></heron-image-field>
        ${textField(
          t('field.alt'),
          block.alt,
          (alt) => change({ ...block, alt }, 'alt'),
          t('field.altHint'),
        )}
        ${textField(t('field.caption'), block.caption ?? '', (caption) =>
          change(withField(block, 'caption', caption || undefined), 'caption'),
        )}
        ${textField(
          t('field.credit'),
          block.credit ?? '',
          (credit) => change(withField(block, 'credit', credit || undefined), 'credit'),
          t('field.creditHint'),
        )}`;
    case 'quiz':
      return renderQuizForm(block, change);
    case 'sql':
      return renderSqlForm(block, change);
    case 'code':
      return renderCodeForm(block, change);
    case 'model':
      return renderModelForm(block, change);
  }
}

function codeArea(label: string, value: string, change: (value: string) => void, hint: string) {
  return html`<label class="field">
    <span>${label}</span>
    <textarea
      class="code"
      rows="3"
      spellcheck="false"
      .value=${live(value)}
      @input=${(e: Event) => change(valueOf(e))}
    ></textarea>
    <small>${hint}</small>
  </label>`;
}

function renderSqlForm(block: BlockOf<'sql'>, change: Change<Block>) {
  return html`${textArea(t('field.task'), block.task, (task) => change({ ...block, task }, 'task'))}
  ${codeArea(
    t('field.setup'),
    block.setup,
    (setup) => change({ ...block, setup }, 'setup'),
    t('field.setupHint'),
  )}
  ${codeArea(
    t('field.query'),
    block.query ?? '',
    (query) => change(withField(block, 'query', query || undefined), 'query'),
    t('field.queryHint'),
  )}
  ${codeArea(
    t('field.solution'),
    block.solution ?? '',
    (solution) => change(withField(block, 'solution', solution || undefined), 'solution'),
    t('field.solutionHint'),
  )}`;
}

function renderCodeForm(block: BlockOf<'code'>, change: Change<Block>) {
  return html`${textArea(t('field.task'), block.task, (task) => change({ ...block, task }, 'task'))}
  ${codeArea(
    t('field.code'),
    block.code ?? '',
    (code) => change(withField(block, 'code', code || undefined), 'code'),
    t('field.codeHint'),
  )}
  ${codeArea(
    t('field.expected'),
    block.expected ?? '',
    (expected) => change(withField(block, 'expected', expected || undefined), 'expected'),
    t('field.expectedHint'),
  )}`;
}

function renderQuizForm(block: BlockOf<'quiz'>, change: Change<Block>) {
  const { options, correct } = block;
  const removeOption = (index: number) =>
    change(
      {
        ...block,
        options: options.toSpliced(index, 1),
        correct: index < correct ? correct - 1 : Math.min(correct, options.length - 2),
      },
      'removeOption',
    );
  return html`${textArea(t('field.question'), block.question, (question) =>
      change({ ...block, question }, 'question'),
    )}
    <fieldset class="options">
      <legend>${t('field.options')}</legend>
      ${options.map(
        (option, index) =>
          html`<div>
            <input
              type="radio"
              name=${`correct-${block.id}`}
              aria-label=${t('quiz.correct', { letter: letter(index) })}
              .checked=${live(index === correct)}
              @change=${() => change({ ...block, correct: index }, 'correct')}
            />
            <input
              type="text"
              aria-label=${t('quiz.option', { letter: letter(index) })}
              .value=${live(option)}
              @input=${(e: Event) =>
                change({ ...block, options: options.with(index, valueOf(e)) }, `option-${index}`)}
            />
            <button
              type="button"
              class="icon"
              aria-label=${t('quiz.removeOption', { letter: letter(index) })}
              ?disabled=${options.length <= 2}
              title=${options.length <= 2 ? t('quiz.minOptions') : nothing}
              @click=${() => removeOption(index)}
            >
              ✕
            </button>
          </div>`,
      )}
      <small>${t('quiz.correctHint')}</small>
      <button type="button" @click=${() => change({ ...block, options: [...options, ''] }, 'add')}>
        ${t('quiz.addOption')}
      </button>
    </fieldset>
    ${textArea(t('field.explanation'), block.explanation, (explanation) =>
      change({ ...block, explanation }, 'explanation'),
    )}`;
}
