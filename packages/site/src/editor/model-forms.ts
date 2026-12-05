// Settings of the models. Most need only the table of parameters; some have fields of their own.
import { limitsOf, MODELS, settingsOf, type ModelSettings, type ParamModel } from '@heron/models';
import { formatNumber } from '@heron/models/i18n';
import type { Block, BlockOf } from '@heron/schema';
import { html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { withField } from '../edit.ts';
import '../library/image-field.ts';
import type { ImageEvent } from '../library/image-field.ts';
import { siteAddress } from '../library/images.ts';
import { t } from '../messages.ts';
import { textArea, textField, type Change } from './block-forms.ts';

type ModelOf<M extends BlockOf<'model'>['model']> = Extract<BlockOf<'model'>, { model: M }>;

const isOn = (event: Event) => (event.target as HTMLInputElement).checked;

function numberInput(
  label: string,
  value: number | undefined,
  set: (value: number | undefined) => void,
  { placeholder, disabled = false }: { placeholder?: number; disabled?: boolean } = {},
) {
  return html`<input
    type="number"
    step="any"
    aria-label=${label}
    placeholder=${placeholder === undefined ? '' : formatNumber(placeholder, 4)}
    ?disabled=${disabled}
    .value=${value === undefined ? '' : String(value)}
    @input=${(event: Event) => {
      const input = event.target as HTMLInputElement;
      // "-" or "1." on the way to a number; the field must not be rewritten under the cursor.
      if (input.validity.badInput) return;
      set(input.value === '' ? undefined : Number(input.value));
    }}
  />`;
}

export function renderModelForm(block: BlockOf<'model'>, change: Change<Block>) {
  switch (block.model) {
    case 'calculator':
      return renderCalculatorForm(block, change);
    case 'find-error':
      return renderFindErrorForm(block, change);
    case 'sequence':
      return html`${renderSequenceFields(block, change)} ${renderParams(block, change)}`;
    case 'osi':
      return html`${textField(
        t('osi.message'),
        block.config.message ?? '',
        (value) =>
          change(
            { ...block, config: withField(block.config, 'message', value || undefined) },
            'message',
          ),
        t('osi.messageHint'),
      )}
      ${renderParams(block, change)}`;
    default:
      return renderParams(block, change);
  }
}

/** Choices and the table of parameters; works for every model that has them. */
function renderParams(block: BlockOf<'model'>, change: Change<Block>) {
  const settings = settingsOf(block);
  const { config, ranges = {}, locked = [] } = settings;
  const params = MODELS[block.model].paramsOf(config) as ParamModel;
  const values = params.resolve(config);
  // Defaults that depend on other parameters follow them; the parameter itself is left out.
  const defaultOf = (name: string) => params.resolve(withField(config, name, undefined))[name];

  const update = (next: ModelSettings, field: string) =>
    change({ ...block, ...next } as unknown as Block, field);
  const setConfig = (name: string, value: unknown) =>
    update({ ...settings, config: withField(config, name, value) }, `value-${name}`);
  const setRange = (name: string, side: 'min' | 'max', value: number | undefined) => {
    const range = withField(ranges[name] ?? {}, side, value);
    const next = withField(ranges, name, Object.keys(range).length > 0 ? range : undefined);
    const used = Object.keys(next).length > 0 ? next : undefined;
    update(withField(settings, 'ranges', used), `${side}-${name}`);
  };
  const setLocked = (name: string, lock: boolean) => {
    const all = [...Object.keys(params.choices), ...Object.keys(params.params)];
    const next = all.filter((n) => (n === name ? lock : locked.includes(n)));
    update(withField(settings, 'locked', next.length > 0 ? next : undefined), `lock-${name}`);
  };

  const row = (name: string) => {
    const spec = params.params[name];
    if (!spec) return nothing;
    const { label, symbol, unit } = params.text(name, values);
    const cell = (column: string) => t('model.cell', { name: label, column });
    const limits = limitsOf(spec, undefined);
    const isLocked = locked.includes(name);
    return html`<tr>
      <th scope="row">
        <b>${symbol}</b>${unit ? html` <i>${unit}</i>` : nothing}
        <small>${label}</small>
      </th>
      <td>
        ${numberInput(
          cell(t('model.value')),
          config[name] as number | undefined,
          (value) => setConfig(name, value),
          { placeholder: defaultOf(name) as number },
        )}
      </td>
      <td>
        <input
          type="checkbox"
          aria-label=${cell(t('model.locked'))}
          .checked=${live(isLocked)}
          @change=${(e: Event) => setLocked(name, isOn(e))}
        />
      </td>
      ${(['min', 'max'] as const).map(
        (side) =>
          html`<td>
            ${numberInput(
              cell(t(`model.${side}`)),
              ranges[name]?.[side],
              (value) => setRange(name, side, value),
              { placeholder: limits[side], disabled: isLocked },
            )}
          </td>`,
      )}
    </tr>`;
  };

  return html`${Object.entries(params.choices).map(([name, { label, options, free }]) => {
      const [first] = Object.keys(options);
      return html`<div class="choice">
        <label class="field">
          <span>${label}</span>
          <select
            .value=${live(String(values[name]))}
            @change=${(e: Event) => {
              const { value } = e.target as HTMLSelectElement;
              setConfig(name, value === first ? undefined : value);
            }}
          >
            ${Object.entries(options).map(
              ([value, text]) =>
                html`<option value=${value} ?selected=${value === values[name]}>${text}</option>`,
            )}
          </select>
        </label>
        ${
          free
            ? html`<label>
                <input
                  type="checkbox"
                  .checked=${live(locked.includes(name))}
                  @change=${(e: Event) => setLocked(name, isOn(e))}
                />
                ${t('model.locked')}
              </label>`
            : nothing
        }
      </div>`;
    })}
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
          ${params.active(values).map(row)}
        </tbody>
      </table>
    </div>
    <small>${t('model.hint')}</small>`;
}

const words = (text: string) => text.split(/[\s,;]+/).filter(Boolean);

function renderSequenceFields(block: ModelOf<'sequence'>, change: Change<Block>) {
  const { config } = block;
  const set = (name: 'sequence' | 'failed', value: string[] | undefined) =>
    change({ ...block, config: withField(config, name, value) }, name);
  return html`<label class="field">
      <span>${t('sequence.steps')}</span>
      <input
        type="text"
        spellcheck="false"
        .value=${(config.sequence ?? []).join(' ')}
        @input=${(e: Event) => {
          const { value } = e.target as HTMLInputElement;
          set('sequence', words(value.replace(/[−–]/g, '-').toUpperCase()));
        }}
      />
      <small>${t('sequence.stepsHint')}</small>
    </label>
    <label class="field">
      <span>${t('sequence.failed')}</span>
      <input
        type="text"
        spellcheck="false"
        .value=${(config.failed ?? []).join(' ')}
        @input=${(e: Event) => {
          const names = words((e.target as HTMLInputElement).value.toLowerCase());
          set('failed', names.length > 0 ? names : undefined);
        }}
      />
      <small>${t('sequence.failedHint')}</small>
    </label>`;
}

function renderCalculatorForm(block: ModelOf<'calculator'>, change: Change<Block>) {
  const { config, locked = [] } = block;
  const { variables, result } = config;
  const update = (next: Partial<typeof config>, field: string) =>
    change({ ...block, config: { ...config, ...next } }, field);
  const lock = (names: string[]) =>
    withField(block, 'locked', names.length > 0 ? names : undefined);

  const setVariable = (
    index: number,
    field: 'name' | 'label' | 'unit' | 'value' | 'min' | 'max',
    value: string | number,
  ) => {
    const old = variables[index] as (typeof variables)[number];
    const next = variables.with(index, { ...old, [field]: value });
    // A lock belongs to the variable, whatever its name is.
    const names =
      field === 'name' ? locked.map((name) => (name === old.name ? String(value) : name)) : locked;
    change(
      { ...lock([...names]), config: { ...config, variables: next } },
      `variable-${index}-${field}`,
    );
  };
  const remove = (index: number) =>
    change(
      {
        ...lock(locked.filter((name) => name !== variables[index]?.name)),
        config: { ...config, variables: variables.toSpliced(index, 1) },
      },
      'remove',
    );
  const add = () => {
    const free = [...'abcdefghijklmnopqrstuvwxyz'].find(
      (c) => !variables.some((v) => v.name === c),
    );
    const variable = { name: free ?? 'x', label: '', unit: '', value: 1, min: 0, max: 10 };
    update({ variables: [...variables, variable] }, 'add');
  };

  const columns = ['name', 'label', 'unit'] as const;
  return html`${textField(
      t('calculator.formula'),
      config.formula,
      (formula) => update({ formula }, 'formula'),
      t('calculator.formulaHint'),
    )}
    <div class="result-fields">
      ${textField(t('calculator.symbol'), result.symbol, (symbol) =>
        update({ result: { ...result, symbol } }, 'symbol'),
      )}
      ${textField(t('calculator.result'), result.label, (label) =>
        update({ result: { ...result, label } }, 'label'),
      )}
      ${textField(t('calculator.unit'), result.unit, (unit) =>
        update({ result: { ...result, unit } }, 'unit'),
      )}
    </div>
    <div class="table">
      <table class="variables">
        <thead>
          <tr>
            <th scope="col">${t('calculator.name')}</th>
            <th scope="col">${t('calculator.label')}</th>
            <th scope="col">${t('calculator.unit')}</th>
            <th scope="col">${t('model.value')}</th>
            <th scope="col">${t('model.min')}</th>
            <th scope="col">${t('model.max')}</th>
            <th scope="col">${t('model.locked')}</th>
            <td></td>
          </tr>
        </thead>
        <tbody>
          ${variables.map((variable, index) => {
            const { name } = variable;
            const cell = (column: string) =>
              t('model.cell', { name: name || String(index + 1), column });
            return html`<tr>
              ${columns.map(
                (field) =>
                  html`<td>
                    <input
                      type="text"
                      class=${field}
                      spellcheck="false"
                      aria-label=${cell(t(`calculator.${field}`))}
                      .value=${live(variable[field])}
                      @input=${(e: Event) =>
                        setVariable(index, field, (e.target as HTMLInputElement).value)}
                    />
                  </td>`,
              )}
              ${(['value', 'min', 'max'] as const).map(
                (field) =>
                  html`<td>
                    ${numberInput(cell(t(`model.${field}`)), variable[field], (value) => {
                      if (value !== undefined) setVariable(index, field, value);
                    })}
                  </td>`,
              )}
              <td>
                <input
                  type="checkbox"
                  aria-label=${cell(t('model.locked'))}
                  .checked=${live(locked.includes(name))}
                  @change=${(e: Event) =>
                    change(
                      lock(isOn(e) ? [...locked, name] : locked.filter((n) => n !== name)),
                      `lock-${index}`,
                    )}
                />
              </td>
              <td>
                <button
                  type="button"
                  class="icon"
                  aria-label=${t('calculator.remove', { name })}
                  ?disabled=${variables.length < 2}
                  title=${variables.length < 2 ? t('calculator.minVariables') : nothing}
                  @click=${() => remove(index)}
                >
                  ✕
                </button>
              </td>
            </tr>`;
          })}
        </tbody>
      </table>
    </div>
    <button
      type="button"
      data-action="add-variable"
      ?disabled=${variables.length >= 8}
      @click=${add}
    >
      ${t('calculator.add')}
    </button>
    ${variables.length >= 8 ? html`<small>${t('calculator.maxVariables')}</small>` : nothing}`;
}

const round = (value: number) => Math.round(value * 10) / 10;

function renderFindErrorForm(block: ModelOf<'find-error'>, change: Change<Block>) {
  const { config } = block;
  const { spots } = config;
  const update = (next: Partial<typeof config>, field: string) =>
    change({ ...block, config: { ...config, ...next } }, field);
  const setSpot = (index: number, next: Partial<(typeof spots)[number]>, field: string) =>
    update(
      { spots: spots.map((spot, i) => (i === index ? { ...spot, ...next } : spot)) },
      `${field}-${index}`,
    );
  const add = (x: number, y: number) =>
    update({ spots: [...spots, { x: round(x), y: round(y), radius: 5, explanation: '' }] }, 'add');

  return html`<heron-image-field
      .src=${config.src}
      @heron-image=${({ detail }: ImageEvent) =>
        update({ src: detail.src, alt: config.alt || detail.title }, `src-${detail.src}`)}
    ></heron-image-field>
    ${textField(
      t('field.alt'),
      config.alt,
      (alt) => update({ alt }, 'alt'),
      t('findError.altHint'),
    )}
    ${textField(
      t('findError.question'),
      config.question ?? '',
      (question) =>
        change(
          { ...block, config: withField(config, 'question', question || undefined) },
          'question',
        ),
      t('findError.questionHint'),
    )}
    ${
      config.src
        ? html`<p class="hint">${t('findError.hint')}</p>
            <div
              class="spots"
              @click=${(event: MouseEvent) => {
                const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
                if (spots.length >= 10) return;
                add(
                  ((event.clientX - box.left) / box.width) * 100,
                  ((event.clientY - box.top) / box.height) * 100,
                );
              }}
            >
              <img src=${siteAddress(config.src)} alt="" draggable="false" />
              ${spots.map(
                ({ x, y, radius }, i) =>
                  html`<span style="left:${x}%;top:${y}%;width:${radius * 2}%"
                    ><b>${i + 1}</b></span
                  >`,
              )}
            </div>`
        : nothing
    }
    ${spots.map((spot, index) => {
      const number = index + 1;
      const field = (name: 'x' | 'y' | 'radius') =>
        html`<label>
          ${t(`findError.${name}`)}
          ${numberInput(
            `${t('findError.spot', { number })}: ${t(`findError.${name}`)}`,
            spot[name],
            (value) => {
              if (value !== undefined) setSpot(index, { [name]: value }, name);
            },
          )}
        </label>`;
      return html`<fieldset class="spot">
        <legend>${t('findError.spot', { number })}</legend>
        ${textArea(t('findError.explanation'), spot.explanation, (explanation) =>
          setSpot(index, { explanation }, 'explanation'),
        )}
        <div>
          ${field('x')} ${field('y')} ${field('radius')}
          <button
            type="button"
            class="icon"
            aria-label=${t('findError.remove', { number })}
            @click=${() => update({ spots: spots.toSpliced(index, 1) }, 'remove')}
          >
            ✕
          </button>
        </div>
      </fieldset>`;
    })}
    <button
      type="button"
      data-action="add-spot"
      ?disabled=${spots.length >= 10}
      @click=${() => add(50, 50)}
    >
      ${t('findError.add')}
    </button>
    ${spots.length >= 10 ? html`<small>${t('findError.maxSpots')}</small>` : nothing}`;
}
