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
  lateToleranceMin: number;
  archivedAt: string | null;
}

export interface AttendanceRecord {
  id: string;
  day: string;
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number;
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
  advances: Decimal;
  deductions: Decimal;
  net: Decimal;
  paidAt: string | null;
  adjustments: Adjustment[];
}
