import { z } from 'zod';
import type { Employee } from './types';

/** Lunes a domingo, con el número de día de la semana que usa el servidor (0 = domingo). */
export const WEEKDAYS = [
  { day: 1, label: 'lunes' },
  { day: 2, label: 'martes' },
  { day: 3, label: 'miércoles' },
  { day: 4, label: 'jueves' },
  { day: 5, label: 'viernes' },
  { day: 6, label: 'sábado' },
  { day: 0, label: 'domingo' },
] as const;

const hhmm = z
  .string()
  .trim()
  .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Usa HH:MM (24 h)');

export const scheduleSchema = z.record(
  z.string(),
  z.object({ start: hhmm, end: hhmm }),
);
export type Schedule = z.input<typeof scheduleSchema>;

const empty = () =>
  Object.fromEntries(
    WEEKDAYS.map(({ day }) => [String(day), { start: '', end: '' }]),
  ) as Schedule;

/** Horario que muestra el formulario: los turnos por día o, en fichas antiguas, la entrada única. */
export function scheduleOf(employee: Employee | null): Schedule {
  const schedule = empty();
  if (employee?.shifts) {
    for (const [day, shift] of Object.entries(employee.shifts))
      schedule[day] = { start: shift.start, end: shift.end ?? '' };
  } else if (employee?.shiftStart) {
    for (const { day } of WEEKDAYS)
      schedule[String(day)] = { start: employee.shiftStart, end: '' };
  }
  return schedule;
}

/** Error del primer día incompleto, o los turnos listos para enviar (`null` = sin horario). */
export function shiftsFrom(
  schedule: Schedule,
):
  | { error: string }
  | { shifts: Record<string, { start: string; end?: string }> | null } {
  const shifts: Record<string, { start: string; end?: string }> = {};
  for (const { day, label } of WEEKDAYS) {
    const { start, end } = schedule[String(day)] ?? { start: '', end: '' };
    if (!start && !end) continue;
    if (!start) return { error: `Falta la entrada del ${label}` };
    if (end && end <= start)
      return {
        error: `La salida del ${label} debe ser posterior a la entrada`,
      };
    shifts[String(day)] = { start, ...(end ? { end } : {}) };
  }
  return { shifts: Object.keys(shifts).length ? shifts : null };
}
