import { normalizeHeader, splitCsv } from '@/lib/csv';

export const MAX_CUSTOMER_ROWS = 300;
export const CUSTOMER_TEMPLATE = `nombre;telefono;correo;limite_fiado
Doña Rosa;999111222;;50
`;
export interface CustomerRow {
  name: string;
  phone?: string;
  email?: string;
  creditLimit?: string;
}
const COLUMNS = {
  nombre: 'name',
  telefono: 'phone',
  correo: 'email',
  limite_fiado: 'creditLimit',
} as const;

/** Lee el CSV de clientes; las reglas de fondo las valida el servidor. */
export function parseCustomers(content: string): CustomerRow[] {
  const text = content.replace(/^﻿/, '');
  const delimiter = (text.split('\n', 1)[0] ?? '').includes(';') ? ';' : ',';
  const [header = [], ...body] = splitCsv(text, delimiter);
  const names = header.map(normalizeHeader);
  if (!names.includes('nombre')) throw new Error('Falta la columna nombre.');
  const filled = body.filter((cells) => cells.some((c) => c.trim()));
  if (!filled.length) throw new Error('El archivo no tiene clientes.');
  if (filled.length > MAX_CUSTOMER_ROWS)
    throw new Error(
      `Máximo ${MAX_CUSTOMER_ROWS} clientes por archivo; divide el tuyo.`,
    );
  return filled.map((cells) => {
    const row: Partial<CustomerRow> = {};
    names.forEach((name, column) => {
      const key = COLUMNS[name as keyof typeof COLUMNS];
      let value = cells[column]?.trim();
      if (!key || !value) return;
      if (key === 'creditLimit')
        value = value.replace(/^(\d+),(\d+)$/, '$1.$2');
      row[key] = value;
    });
    return row as CustomerRow;
  });
}
