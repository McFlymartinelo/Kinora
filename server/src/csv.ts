/** CSV à la française : point-virgule, pour s'ouvrir directement dans Excel et LibreOffice. */
export function writeCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (value: string | number | null | undefined) => {
    let s = String(value ?? '');
    // Un tableur exécuterait « =… » comme une formule ; l'apostrophe est retirée à la relecture.
    if (/^'*[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\r\n]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
}

export interface CsvRow {
  line: number;
  cells: string[];
}
/** Accepte « ; », « , » ou tabulation, selon l'en-tête. */
export function readCsv(source: string): CsvRow[] {
  const text = source.replace(/^\uFEFF/, '');
  const header = text.slice(0, text.search(/\r?\n|$/));
  const count = (d: string) => header.split(d).length;
  const delimiter = [';', ',', '\t'].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const endCell = () => {
    cells.push(value.replace(/^'(?='*[=+\-@\t\r])/, ''));
    value = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some((c) => c.trim())) rows.push({ line: start, cells });
    cells = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '\n') line++;
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && value === '') quoted = true;
    else if (c === delimiter) endCell();
    else if (c === '\n') {
      endRow();
      start = line;
    } else if (c !== '\r') value += c;
  }
  if (value || cells.length) endRow();
  return rows;
}
