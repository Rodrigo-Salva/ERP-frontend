import { describe, expect, it } from 'vitest';
import { splitInstallments } from '@/features/customers/components/payment-plan-section';

describe('splitInstallments', () => {
  it('reparte en cuotas iguales y la última lleva el sobrante', () => {
    const rows = splitInstallments('100.00', 3, '2027-01-10');
    expect(rows.map((r) => r.amount)).toEqual(['33.33', '33.33', '33.34']);
    expect(rows.map((r) => r.dueOn)).toEqual([
      '2027-01-10',
      '2027-02-09',
      '2027-03-11',
    ]);
  });

  it('la suma de las cuotas es igual a la deuda', () => {
    const rows = splitInstallments('250.75', 7, '2027-01-01');
    const total = rows.reduce(
      (a, r) => a + Math.round(Number(r.amount) * 100),
      0,
    );
    expect(total).toBe(25075);
  });
});
