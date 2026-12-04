import { createTranslator, formatNumber } from './i18n.ts';
import type { ParamModel } from './params.ts';

const t = createTranslator({
  params: 'Parametri (noklusējums; robežas):',
  auto: 'aprēķina no citiem',
  choice: 'izvēle: {options}',
  locked:
    'Laukā "locked" uzskaita parametrus, kurus skolēns nedrīkst mainīt. Laukā "ranges" var sašaurināt slīdņu robežas, piemēram, {"{name}": {"max": {max}}}; sākuma vērtībai jābūt šajās robežās.',
});

/** Text for AI prompts: what the model shows and everything that can be configured. */
export function describeParams(intro: string, model: ParamModel, notes = ''): string {
  const defaults = model.resolve({});
  const choices = Object.entries(model.choices).map(([name, { label, options }]) => {
    const list = Object.entries(options).map(([value, text]) => `"${value}" (${text})`);
    return `- ${name}: ${label} (${t('choice', { options: list.join(', ') })})`;
  });
  const params = Object.entries(model.params).map(([name, spec]) => {
    const { label, symbol, unit } = model.text(name, defaults);
    const initial = spec.default === undefined ? t('auto') : formatNumber(spec.default, 4);
    const limits = `${formatNumber(spec.min, 4)}–${formatNumber(spec.max, 4)}`;
    return `- ${name}: ${label} ${symbol}${unit && `, ${unit}`} (${initial}; ${limits})`;
  });
  const [name = '', spec] = Object.entries(model.params)[0] ?? [];
  const locked = t('locked', { name, max: (spec?.max ?? 0) / 2 });
  return [intro, t('params'), ...choices, ...params, locked, notes].filter(Boolean).join('\n');
}
