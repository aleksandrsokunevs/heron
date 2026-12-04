/** Minimal typed i18n: UI text lives in dictionaries, code only refers to keys. */
export type Params = Record<string, string | number>;

export function createTranslator<K extends string>(dictionary: Record<K, string>) {
  return (key: K, params: Params = {}): string =>
    dictionary[key].replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}

/** Formats a number for Latvian text: decimal comma, real minus sign, no trailing zeros. */
export function formatNumber(value: number, maxDecimals = 2): string {
  const text = new Intl.NumberFormat('lv-LV', {
    maximumFractionDigits: maxDecimals,
    useGrouping: false,
  }).format(value);
  return text.replace(/^-(0(,0*)?)$/, '$1').replace('-', '−');
}

/** Keeps the digits that matter: 482.549 → "482,5", 0.0040213 → "0,004021". */
export function formatSignificant(value: number, digits = 4): string {
  if (value === 0 || !Number.isFinite(value)) return formatNumber(value);
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  if (magnitude < -6 || magnitude > 12) {
    const power = [...String(magnitude)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? '⁻').join('');
    return `${formatNumber(value / 10 ** magnitude, digits - 1)}·10${power}`;
  }
  return formatNumber(value, Math.max(0, digits - 1 - magnitude));
}

const SI_PREFIXES = ['n', 'µ', 'm', '', 'k', 'M', 'G'];

/** With the prefix that gives a number from 1 to 999: 0.004 A → "4 mA". */
export function formatSi(value: number, unit: string): string {
  const exponent = value === 0 ? 0 : Math.floor(Math.log10(Math.abs(value) * (1 + 1e-12)) / 3);
  const index = Math.min(SI_PREFIXES.length - 1, Math.max(0, exponent + 3));
  return `${formatSignificant(value / 1000 ** (index - 3), 4)} ${SI_PREFIXES[index]}${unit}`;
}
