import { describe, expect, it } from 'vitest';
import { operationCards } from '@/features/dashboard/operations';
import type { Operations } from '@/features/dashboard/types';

const ops = (extra: Partial<Operations> = {}): Operations => ({
  appointments: {
    today: 5,
    pending: 3,
    completed: 2,
    unpaid: 1,
    next: {
      startsAt: '2026-12-24T15:00:00.000Z',
      customerName: 'Ana',
      serviceName: 'Corte',
      professionalName: 'Lucía',
    },
  },
  deliveries: { pending: 2, assigned: 1, onTheWay: 4 },
  attendance: {
    employees: 6,
    present: 4,
    absent: 1,
    justified: 0,
    notMarked: 1,
    late: 2,
  },
  production: { runsToday: 2, unitsToday: '16' },
  payables: { total: '150', overdue: '50', suppliers: 2, overdueSuppliers: 1 },
  ...extra,
});

const all = {
  canSell: true,
  isManager: true,
  enabled: () => true,
  time: () => '10:00',
  money: (v: string) => `S/ ${v}`,
};
const keys = (cards: ReturnType<typeof operationCards>) =>
  cards.map((c) => c.key);

describe('tarjetas operativas del panel', () => {
  it('sin datos no muestra nada', () => {
    expect(operationCards(undefined, all)).toEqual([]);
  });

  it('el gerente ve las cinco, con sus números y a dónde llevan', () => {
    const cards = operationCards(ops(), all);
    expect(keys(cards)).toEqual([
      'appointments',
      'deliveries',
      'attendance',
      'production',
      'payables',
    ]);
    const [appointments, deliveries, attendance, production, payables] = cards;
    expect(appointments).toMatchObject({
      value: '3',
      path: 'appointments',
    });
    expect(appointments!.hint).toContain('5 citas hoy');
    expect(appointments!.hint).toContain('1 atendida sin cobrar');
    expect(appointments!.hint).toContain('Próxima 10:00: Ana (Corte)');
    expect(deliveries).toMatchObject({ value: '2', path: 'deliveries' });
    expect(deliveries!.hint).toBe('1 asignado · 4 en camino');
    expect(attendance).toMatchObject({ value: '4 de 6', path: 'payroll' });
    expect(attendance!.hint).toContain('1 falta');
    expect(attendance!.hint).toContain('1 sin anotar');
    expect(attendance!.hint).toContain('2 tardanzas');
    expect(production).toMatchObject({ value: '2', path: 'production' });
    expect(production!.hint).toBe('16 unidades producidas');
    expect(payables).toMatchObject({
      value: 'S/ 150',
      path: 'purchases',
      hint: 'Vencido S/ 50 · 1 proveedor con pago vencido',
    });
  });

  it('el cajero solo ve citas y reparto, aunque el servidor mandara más', () => {
    const cards = operationCards(ops(), { ...all, isManager: false });
    expect(keys(cards)).toEqual(['appointments', 'deliveries']);
  });

  it('respeta los módulos apagados y los datos que el servidor no envía', () => {
    const only = operationCards(ops(), {
      ...all,
      enabled: (m) => m === 'production',
    });
    expect(keys(only)).toEqual(['production']);
    const noManager = operationCards(
      ops({ attendance: null, production: null, payables: null }),
      all,
    );
    expect(keys(noManager)).toEqual(['appointments', 'deliveries']);
  });

  it('cuida el singular y el día sin movimiento', () => {
    const cards = operationCards(
      ops({
        appointments: {
          today: 1,
          pending: 0,
          completed: 1,
          unpaid: 0,
          next: null,
        },
        production: { runsToday: 0, unitsToday: '0' },
        payables: {
          total: '40',
          overdue: '0',
          suppliers: 2,
          overdueSuppliers: 0,
        },
        attendance: {
          employees: 1,
          present: 1,
          absent: 0,
          justified: 0,
          notMarked: 0,
          late: 0,
        },
      }),
      all,
    );
    expect(cards[0]!.hint).toBe('1 cita hoy');
    expect(cards[2]!.hint).toBe('Presentes · 0 faltas · 0 sin anotar');
    expect(cards[3]!.hint).toBe('Aún no se produjo nada hoy');
    expect(cards[4]!.hint).toBe('2 proveedores · nada vencido');
    expect(
      operationCards(
        ops({
          appointments: {
            today: 0,
            pending: 0,
            completed: 0,
            unpaid: 0,
            next: null,
          },
        }),
        all,
      )[0]!.hint,
    ).toBe('Sin citas hoy');
  });
});
