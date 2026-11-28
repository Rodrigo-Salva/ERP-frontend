/** Lectura del archivo CSV de productos. Las reglas de negocio las valida el servidor. */

export const IMPORT_COLUMNS = {
  nombre: 'name',
  sku: 'sku',
  codigo_barras: 'barcode',
  categoria: 'category',
  unidad: 'unit',
  costo: 'cost',
  precio: 'price',
  stock_minimo: 'lowStockThreshold',
  stock_inicial: 'initialStock',
} as const;

const REQUIRED = ['nombre', 'sku', 'costo', 'precio'];
const NUMERIC: string[] = [
  'cost',
  'price',
  'lowStockThreshold',
  'initialStock',
];
export const MAX_IMPORT_ROWS = 300;

export const TEMPLATE = `${Object.keys(IMPORT_COLUMNS).join(';')}
Arroz 1 kg;ARROZ-1;;Abarrotes;UND;3.20;4.50;5;20
`;

export type ImportRow = Partial<
  Record<(typeof IMPORT_COLUMNS)[keyof typeof IMPORT_COLUMNS], string>
>;

/** Excel suele guardar el CSV en Windows-1252; se detecta para no romper los acentos. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function split(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      rows.push([...row, field]);
      row = [];
      field = '';
    } else if (char !== '\r') field += char;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  return rows;
}

const normalizeHeader = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '_');

export function parseProducts(content: string): ImportRow[] {
  const text = content.replace(/^﻿/, '');
  const firstLine = text.split('\n', 1)[0] ?? '';
  // Excel en español separa con «;»; otros programas con «,».
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const [header = [], ...body] = split(text, delimiter);
  const names = header.map(normalizeHeader);
  const missing = REQUIRED.filter((column) => !names.includes(column));
  if (missing.length)
    throw new Error(`Faltan columnas: ${missing.join(', ')}.`);

  const filled = body.filter((cells) => cells.some((c) => c.trim()));
  if (!filled.length) throw new Error('El archivo no tiene productos.');
  if (filled.length > MAX_IMPORT_ROWS)
    throw new Error(
      `Máximo ${MAX_IMPORT_ROWS} productos por archivo; divide el tuyo.`,
    );

  return filled.map((cells, index) => {
    const row: ImportRow = {};
    names.forEach((name, column) => {
      const key = IMPORT_COLUMNS[name as keyof typeof IMPORT_COLUMNS];
      let value = cells[column]?.trim();
      if (!key || !value) return;
      if (delimiter === ';' && NUMERIC.includes(key))
        value = value.replace(/^(\d+),(\d+)$/, '$1.$2');
      if (key === 'barcode' && /^\d[.,]?\d*E\+\d+$/i.test(value))
        throw new Error(
          `Fila ${index + 2}: Excel cambió el código de barras a «${value}». Da formato de texto a esa columna.`,
        );
      row[key] = value;
    });
    return row;
  });
}
