import { paramLimits, PID_PARAM_NAMES, resolvePidConfig, type PidParam } from '@heron/models/pid';
import { formatNumber } from '@heron/models/i18n';
import { PARAM_TEXT, t as pid } from '@heron/models/pid/messages';
import type { Block, BlockOf } from '@heron/schema';
import { html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { withField } from '../edit.ts';
import '../library/image-field.ts';
import type { ImageEvent } from '../library/image-field.ts';
import { t } from '../messages.ts';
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
    case 'model':
      return renderModelForm(block, change);
  }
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

/** Without a regulator these are the only parameters that do anything. */
const OPEN_PARAMS: readonly PidParam[] = ['plantGain', 'tau', 'deadTime', 'setpoint', 'duration'];

function renderModelForm(block: BlockOf<'model'>, change: Change<Block>) {
  const { config, ranges = {}, locked = [] } = block;
  const open = config.mode === 'open';
  const defaults = resolvePidConfig(
    Object.fromEntries(
      Object.entries(config).filter(([name]) => name === 'tau' || name === 'deadTime'),
    ),
  );

  const setRange = (name: PidParam, side: 'min' | 'max', value: number | undefined) => {
    const range = withField(ranges[name] ?? {}, side, value);
    const next = withField(ranges, name, Object.keys(range).length > 0 ? range : undefined);
    const used = Object.keys(next).length > 0 ? next : undefined;
    change(withField(block, 'ranges', used), `${side}-${name}`);
  };
  const setLocked = (name: PidParam, lock: boolean) => {
    const next = PID_PARAM_NAMES.filter((n) => (n === name ? lock : locked.includes(n)));
    change(withField(block, 'locked', next.length > 0 ? next : undefined), `lock-${name}`);
  };

  const row = (name: PidParam) => {
    const { symbol, unit } = PARAM_TEXT[name];
    const label = open && name === 'setpoint' ? pid('param.input') : pid(`param.${name}`);
    const cell = (column: string) => t('model.cell', { name: label, column });
    const limits = paramLimits(name);
    const number = (
      column: string,
      value: number | undefined,
      placeholder: number,
      set: (value: number | undefined) => void,
      disabled = false,
    ) =>
      html`<input
        type="number"
        step="any"
        aria-label=${cell(column)}
        placeholder=${formatNumber(placeholder)}
        ?disabled=${disabled}
        .value=${value === undefined ? '' : String(value)}
        @input=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          // "-" or "1." on the way to a number; the field must not be rewritten under the cursor.
          if (input.validity.badInput) return;
          set(input.value === '' ? undefined : Number(input.value));
        }}
      />`;
    const isLocked = locked.includes(name);
    return html`<tr>
      <th scope="row">
        <b>${open && name === 'setpoint' ? 'u' : symbol}</b
        >${unit ? html` <i>${unit}</i>` : nothing}
        <small>${label}</small>
      </th>
      <td>
        ${number(t('model.value'), config[name], defaults[name], (value) =>
          change({ ...block, config: withField(config, name, value) }, `value-${name}`),
        )}
      </td>
      <td>
        <input
          type="checkbox"
          aria-label=${cell(t('model.locked'))}
          .checked=${live(isLocked)}
          @change=${(e: Event) => setLocked(name, (e.target as HTMLInputElement).checked)}
        />
      </td>
      <td>
        ${number(t('model.min'), ranges[name]?.min, limits.min, (value) => setRange(name, 'min', value), isLocked)}
      </td>
      <td>
        ${number(t('model.max'), ranges[name]?.max, limits.max, (value) => setRange(name, 'max', value), isLocked)}
      </td>
    </tr>`;
  };

  return html`<label class="field">
      <span>${t('model.mode')}</span>
      <select
        .value=${live(config.mode ?? 'closed')}
        @change=${(e: Event) =>
          change(
            {
              ...block,
              config: withField(config, 'mode', valueOf(e) === 'open' ? 'open' : undefined),
            },
            'mode',
          )}
      >
        <option value="closed" ?selected=${!open}>${t('model.closed')}</option>
        <option value="open" ?selected=${open}>${t('model.open')}</option>
      </select>
    </label>
    <div class="table">
      <table>
        <thead>
          <tr>
            <th scope="col">${t('model.parameter')}</th>
            <th scope="col">${t('model.value')}</th>
            <th scope="col">${t('model.locked')}</th>
            <th scope="col">${t('model.min')}</th>
            <th scope="col">${t('model.max')}</th>
          </tr>
        </thead>
        <tbody>
          ${(open ? OPEN_PARAMS : PID_PARAM_NAMES).map(row)}
        </tbody>
      </table>
    </div>
    <small>${t('model.hint')}</small>`;
}
