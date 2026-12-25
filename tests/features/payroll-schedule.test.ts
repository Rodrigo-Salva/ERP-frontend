import { describe, expect, it } from 'vitest';
import {
  scheduleOf,
  shiftsFrom,
  WEEKDAYS,
  type Schedule,
} from '@/features/payroll/schedule';
import type { Employee } from '@/features/payroll/types';

const employee = (extra: Partial<Employee>): Employee => ({
  id: 'e1',
  branchId: 'b1',
  name: 'Rosa',
  phone: null,
  position: null,
  baseSalary: '1000',
  shiftStart: null,
  shifts: null,
  lateToleranceMin: 5,
  overtimeMultiplier: '0',
  dailyHours: '8',
  commissionRate: '0',
  professionalId: null,
  userId: null,
  archivedAt: null,
  ...extra,
});
const blank = (): Schedule =>
  Object.fromEntries(
    WEEKDAYS.map(({ day }) => [String(day), { start: '', end: '' }]),
  );

describe('horario del empleado', () => {
  it('va de lunes a domingo con los números del servidor', () => {
    expect(WEEKDAYS.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it('un empleado nuevo no trae horario', () => {
    const empty = scheduleOf(null);
    expect(Object.keys(empty)).toHaveLength(7);
    expect(shiftsFrom(empty)).toEqual({ shifts: null });
  });

  it('carga los turnos por día, y deja en blanco los que descansa', () => {
    const schedule = scheduleOf(
      employee({
        shifts: {
          '1': { start: '08:00', end: '17:00' },
          '6': { start: '09:00' },
        },
      }),
    );
    expect(schedule['1']).toEqual({ start: '08:00', end: '17:00' });
    expect(schedule['6']).toEqual({ start: '09:00', end: '' });
    expect(schedule['3']).toEqual({ start: '', end: '' });
  });

  it('una ficha antigua con entrada única se muestra en todos los días', () => {
    const schedule = scheduleOf(employee({ shiftStart: '07:30' }));
    for (const { day } of WEEKDAYS)
      expect(schedule[String(day)]).toEqual({ start: '07:30', end: '' });
  });

  it('arma los turnos para enviar, sin salida si no se indicó', () => {
    const schedule = blank();
    schedule['1'] = { start: '08:00', end: '17:00' };
    schedule['0'] = { start: '10:00', end: '' };
    expect(shiftsFrom(schedule)).toEqual({
      shifts: {
        '1': { start: '08:00', end: '17:00' },
        '0': { start: '10:00' },
      },
    });
  });

  it('avisa de qué día está mal: falta la entrada o la salida no es posterior', () => {
    const noStart = blank();
    noStart['3'] = { start: '', end: '17:00' };
    expect(shiftsFrom(noStart)).toEqual({
      error: 'Falta la entrada del miércoles',
    });
    const backwards = blank();
    backwards['5'] = { start: '17:00', end: '08:00' };
    expect(shiftsFrom(backwards)).toEqual({
      error: 'La salida del viernes debe ser posterior a la entrada',
    });
  });
});
