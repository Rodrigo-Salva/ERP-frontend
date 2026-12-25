import { describe, expect, it } from 'vitest';
import { dayLabel, dueText } from '@/features/purchases/due';

describe('vencimientos de proveedores', () => {
  it('muestra la fecha como día/mes/año', () => {
    expect(dayLabel('2027-01-09')).toBe('09/01/2027');
  });

  it('dice si venció, vence hoy o falta', () => {
    expect(dueText('2027-01-06', '2027-01-09')).toBe('venció hace 3 días');
    expect(dueText('2027-01-08', '2027-01-09')).toBe('venció hace 1 día');
    expect(dueText('2027-01-09', '2027-01-09')).toBe('vence hoy');
    expect(dueText('2027-01-10', '2027-01-09')).toBe('vence en 1 día');
    expect(dueText('2027-02-09', '2027-01-09')).toBe('vence en 31 días');
  });
});
