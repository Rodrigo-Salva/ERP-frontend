import { describe, expect, it } from 'vitest';
import {
  decodeCsv,
  parseProducts,
  TEMPLATE,
} from '@/features/catalog/import-csv';

describe('lectura del CSV de productos', () => {
  it('lee la plantilla', () => {
    expect(parseProducts(TEMPLATE)).toEqual([
      {
        name: 'Arroz 1 kg',
        sku: 'ARROZ-1',
        category: 'Abarrotes',
        unit: 'UND',
        cost: '3.20',
        price: '4.50',
        lowStockThreshold: '5',
        initialStock: '20',
      },
    ]);
  });

  it('lee el impuesto propio del producto', () => {
    expect(
      parseProducts(
        'nombre;sku;costo;precio;impuesto\nPan;PAN;1;2;0\nLibro;LIB;5;9;10,5',
      ),
    ).toEqual([
      { name: 'Pan', sku: 'PAN', cost: '1', price: '2', taxRate: '0' },
      { name: 'Libro', sku: 'LIB', cost: '5', price: '9', taxRate: '10.5' },
    ]);
  });

  it('admite comillas, BOM, cabeceras con acentos y decimales con coma', () => {
    const rows = parseProducts(
      '﻿Nombre;SKU;Categoría;Costo;Precio\r\n"Aceite ""extra""; 1 L";AC1;Abarrotes;7,50;9\r\n;;;;\r\n',
    );
    expect(rows).toEqual([
      {
        name: 'Aceite "extra"; 1 L',
        sku: 'AC1',
        category: 'Abarrotes',
        cost: '7.50',
        price: '9',
      },
    ]);
  });

  it('explica columnas faltantes y códigos dañados por Excel', () => {
    expect(() => parseProducts('nombre,sku\nA,B')).toThrow(
      'Faltan columnas: costo, precio.',
    );
    expect(() =>
      parseProducts('nombre,sku,costo,precio,codigo_barras\nA,B,1,2,7.75E+12'),
    ).toThrow(/Fila 2.*código de barras/);
    expect(() => parseProducts('nombre,sku,costo,precio\n')).toThrow(
      'no tiene productos',
    );
  });

  it('lee archivos guardados en Windows-1252', () => {
    const bytes = new Uint8Array([0x50, 0x69, 0xf1, 0x61]); // «Piña»
    expect(decodeCsv(bytes.buffer)).toBe('Piña');
  });
});
