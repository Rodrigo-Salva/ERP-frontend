import type { Decimal } from '@/lib/api/types';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'JUSTIFIED';
export type AdjustmentKind = 'BONUS' | 'ADVANCE' | 'DEDUCTION';

export interface Employee {
  id: string;
  branchId: string;
  name: string;
  phone: string | null;
  position: string | null;
  baseSalary: Decimal;
  /** Hora de entrada del turno (HH:MM); sin ella no se miden tardanzas. */
  shiftStart: string | null;
  /** Turnos por día de la semana (0 = domingo); los días que faltan son de descanso. */
  shifts: Record<string, { start: string; end?: string }> | null;
  lateToleranceMin: number;
  /** Multiplicador de la hora extra (0 = no se paga). */
  overtimeMultiplier: Decimal;
  dailyHours: Decimal;
  /** % de comisión; se cobra por lo que atiende su profesional o vende su usuario vinculados. */
  commissionRate: Decimal;
  professionalId: string | null;
  userId: string | null;
  archivedAt: string | null;
}

export interface AttendanceRecord {
  id: string;
  day: string;
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number;
  overtimeMinutes: number;
  note: string | null;
}

export interface AttendanceRow {
  employeeId: string;
  name: string;
  position: string | null;
  record: AttendanceRecord | null;
}

export interface Adjustment {
  id: string;
  kind: AdjustmentKind;
  amount: Decimal;
  note: string | null;
}

export interface PayrollRow {
  employeeId: string;
  name: string;
  position: string | null;
  baseSalary: Decimal;
  absentDays: number;
  justifiedDays: number;
  presentDays: number;
  lateDays: number;
  lateMinutes: number;
  absenceDiscount: Decimal;
  bonuses: Decimal;
  commission: Decimal;
  /** Minutos extra del mes y lo que se paga por ellos. */
  overtimeMinutes: number;
  overtime: Decimal;
  /** Lo cobrado (neto de devoluciones) sobre lo que se calculó la comisión. */
  commissionBase: Decimal;
  advances: Decimal;
  deductions: Decimal;
  net: Decimal;
  paidAt: string | null;
  adjustments: Adjustment[];
}
