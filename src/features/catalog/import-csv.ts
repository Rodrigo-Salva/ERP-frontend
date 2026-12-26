/** Lectura del archivo CSV de productos. Las reglas de negocio las valida el servidor. */

import { normalizeHeader, splitCsv as split } from '@/lib/csv';
export { decodeCsv } from '@/lib/csv';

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
  impuesto: 'taxRate',
} as const;

const REQUIRED = ['nombre', 'sku', 'costo', 'precio'];
const NUMERIC: string[] = [
  'cost',
  'price',
  'lowStockThreshold',
  'initialStock',
  'taxRate',
];
export const MAX_IMPORT_ROWS = 300;

export const TEMPLATE = `${Object.keys(IMPORT_COLUMNS).join(';')}
Arroz 1 kg;ARROZ-1;;Abarrotes;UND;3.20;4.50;5;20;
`;

export type ImportRow = Partial<
  Record<(typeof IMPORT_COLUMNS)[keyof typeof IMPORT_COLUMNS], string>
>;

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
