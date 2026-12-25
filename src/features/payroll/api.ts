import { api } from '@/lib/api/client';
import type { ListParams, Page } from '@/lib/api/types';
import type {
  AdjustmentKind,
  AttendanceRow,
  AttendanceStatus,
  Employee,
  PayrollRow,
} from './types';

const base = (o: string) => `/organizations/${o}`;

export const payrollPrefix = (o: string) =>
  ['organizations', o, 'payroll'] as const;
export const employeesKey = (o: string, params?: unknown) =>
  [...payrollPrefix(o), 'employees', params ?? {}] as const;
export const attendanceKey = (o: string, day: string) =>
  [...payrollPrefix(o), 'attendance', day] as const;
export const sheetKey = (o: string, month: string) =>
  [...payrollPrefix(o), 'sheet', month] as const;

export const fetchEmployees = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Employee>>(`${base(o)}/employees`, {
    query: { ...params },
    signal,
  });

export interface EmployeeBody {
  branchId?: string;
  name?: string;
  phone?: string | null;
  position?: string | null;
  baseSalary?: string;
  shiftStart?: string | null;
  shifts?: Record<string, { start: string; end?: string }> | null;
  lateToleranceMin?: number;
  overtimeMultiplier?: string;
  dailyHours?: string;
  commissionRate?: string;
  professionalId?: string | null;
  userId?: string | null;
  archived?: boolean;
}

export const saveEmployee = (o: string, body: EmployeeBody, id?: string) =>
  id
    ? api.patch<Employee>(`${base(o)}/employees/${id}`, { body })
    : api.post<Employee>(`${base(o)}/employees`, { body });

export const fetchAttendance = (o: string, day: string, signal?: AbortSignal) =>
  api.get<{ day: string; items: AttendanceRow[] }>(`${base(o)}/attendance`, {
    query: { day },
    signal,
  });

export const checkIn = (o: string, employeeId: string) =>
  api.post<unknown>(`${base(o)}/attendance/check-in`, {
    body: { employeeId },
  });

export const checkOut = (o: string, employeeId: string) =>
  api.post<unknown>(`${base(o)}/attendance/check-out`, {
    body: { employeeId },
  });

export const markAttendance = (
  o: string,
  body: { employeeId: string; day: string; status: AttendanceStatus },
) => api.post<unknown>(`${base(o)}/attendance/mark`, { body });

export const fetchSheet = (o: string, month: string, signal?: AbortSignal) =>
  api.get<{ month: string; totalNet: string; items: PayrollRow[] }>(
    `${base(o)}/payroll`,
    { query: { month }, signal },
  );

export const addAdjustment = (
  o: string,
  body: {
    employeeId: string;
    month: string;
    kind: AdjustmentKind;
    amount: string;
    note?: string;
  },
) => api.post<unknown>(`${base(o)}/payroll/adjustments`, { body });

export const removeAdjustment = (o: string, id: string) =>
  api.post<unknown>(`${base(o)}/payroll/adjustments/${id}/remove`, {
    body: {},
  });

export const payMonth = (o: string, employeeId: string, month: string) =>
  api.post<unknown>(`${base(o)}/payroll/pay`, { body: { employeeId, month } });

/** Planilla del mes en Excel o CSV, vía BFF. */
export const payrollExportUrl = (
  o: string,
  month: string,
  format: 'csv' | 'xlsx',
) => `/api/bff${base(o)}/payroll-report/${format}?month=${month}`;

export interface LinkOption {
  id: string;
  name: string;
}

/** Profesionales de la agenda a los que se puede vincular un empleado para su comisión. */
export const fetchProfessionalOptions = async (
  o: string,
  signal?: AbortSignal,
): Promise<LinkOption[]> =>
  (
    await api.get<Page<LinkOption>>(`${base(o)}/professionals`, {
      query: { limit: 100 },
      signal,
    })
  ).items;

/** Usuarios del sistema (solo los ve quien administra la tienda). */
export const fetchUserOptions = async (
  o: string,
  signal?: AbortSignal,
): Promise<LinkOption[]> =>
  (
    await api.get<Page<{ user: { id: string; name: string } }>>(
      `${base(o)}/members`,
      { query: { limit: 100 }, signal },
    )
  ).items.map((m) => ({ id: m.user.id, name: m.user.name }));
