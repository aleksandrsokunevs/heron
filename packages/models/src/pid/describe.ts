import { formatNumber } from '../i18n.ts';
import { PID_PARAM_NAMES, PID_PARAMS } from './config.ts';
import { PARAM_TEXT, t } from './messages.ts';

/** Plain-text description of the model for AI prompts. */
export function describePidStep(): string {
  const params = PID_PARAM_NAMES.map((name) => {
    const { min, max, default: value } = PID_PARAMS[name];
    const { symbol, unit } = PARAM_TEXT[name];
    const initial =
      value === undefined
        ? t('describe.defaultDuration', { max: formatNumber(max) })
        : formatNumber(value);
    const label = `${t(`param.${name}`)} ${symbol}${unit && `, ${unit}`}`;
    return `- ${name}: ${label} (${initial}; ${formatNumber(min)}–${formatNumber(max)})`;
  });
  return [t('describe.intro'), t('describe.params'), ...params, t('describe.locked')].join('\n');
}
