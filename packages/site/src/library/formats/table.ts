/** Rows of a CSV file. Latvian Excel writes semicolons, other programs commas or tabs. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.slice(0, source.search(/[\r\n]|$/));
  const count = (sign: string) => firstLine.split(sign).length;
  const separator = [';', ',', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a));

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < source.length; i++) {
    const sign = source[i] ?? '';
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (sign === '"' && cell === '') quoted = true;
    else if (sign === separator) {
      row.push(cell);
      cell = '';
    } else if (sign === '\n') endRow();
    else if (sign !== '\r') cell += sign;
  }
  endRow();
  return rows;
}

export type Sheet = { name: string; rows: string[][] };

const numbers = new Intl.NumberFormat('lv-LV', { maximumFractionDigits: 6, useGrouping: false });

/** Excel keeps dates without a time zone, so they are read as UTC. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return numbers.format(value);
  if (!(value instanceof Date)) return String(value);
  const [date = '', time = ''] = value.toISOString().split('T');
  const day = date.split('-').reverse().join('.');
  return time.startsWith('00:00:00') ? day : `${day} ${time.slice(0, 5)}`;
}

export async function readExcel(file: Blob): Promise<Sheet[]> {
  // The other entry of the package starts a worker from a blob, which the policy of the site forbids.
  const { default: readSheets } = await import('read-excel-file/universal');
  const sheets = await readSheets(file);
  return sheets.map(({ sheet, data }) => ({
    name: sheet,
    rows: data.map((row) => row.map(cellText)),
  }));
}
