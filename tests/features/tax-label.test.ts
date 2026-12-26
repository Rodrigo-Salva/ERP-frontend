import { describe, expect, it } from 'vitest';
import { taxBreakdown, taxLabel } from '@/features/sales/types';

describe('etiqueta de impuestos', () => {
  it('muestra la tasa única, incluidos o agregados', () => {
    expect(
      taxLabel({
        taxRate: '18.0000',
        taxIncluded: false,
        lines: [{ taxRate: '18.0000' }, { taxRate: '18' }],
      }),
    ).toBe('Impuestos (18% agregados)');
    expect(taxLabel({ taxRate: '10', taxIncluded: true, lines: [{}] })).toBe(
      'Impuestos (10% incluidos)',
    );
  });

  it('avisa cuando las líneas tienen tasas distintas', () => {
    expect(
      taxLabel({
        taxRate: '18',
        taxIncluded: false,
        lines: [{ taxRate: '0' }, { taxRate: '18' }],
      }),
    ).toBe('Impuestos (varias tasas, agregados)');
  });
});

describe('desglose del impuesto por tasa', () => {
  it('suma cada tasa y solo aparece si hay más de una', () => {
    const lines = [
      { taxRate: '0', tax: '0' },
      { taxRate: '18.0000', tax: '3.6000' },
      { taxRate: '18', tax: '1.80' },
      { taxRate: '10', tax: '2' },
    ];
    expect(taxBreakdown({ taxRate: '18', lines })).toEqual([
      { rate: 18, tax: '5.4000' },
      { rate: 10, tax: '2' },
      { rate: 0, tax: '0' },
    ]);
    expect(taxBreakdown({ taxRate: '18', lines: lines.slice(1, 3) })).toEqual(
      [],
    );
  });
});
