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
