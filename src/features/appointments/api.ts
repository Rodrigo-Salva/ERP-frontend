import { api } from '@/lib/api/client';
import type { ListParams, Page } from '@/lib/api/types';
import type {
  Appointment,
  AppointmentService,
  AppointmentStatus,
  Professional,
  Slot,
} from './types';

const base = (o: string) => `/organizations/${o}`;

export const appointmentsPrefix = (o: string) =>
  ['organizations', o, 'appointments'] as const;
export const agendaKey = (o: string, params?: unknown) =>
  [...appointmentsPrefix(o), 'agenda', params ?? {}] as const;
export const servicesKey = (o: string, params?: unknown) =>
  [...appointmentsPrefix(o), 'services', params ?? {}] as const;
export const professionalsKey = (o: string, params?: unknown) =>
  [...appointmentsPrefix(o), 'professionals', params ?? {}] as const;
export const slotsKey = (o: string, params: unknown) =>
  [...appointmentsPrefix(o), 'slots', params] as const;

export interface AgendaParams {
  fromDay: string;
  toDay: string;
  professionalId?: string;
  status?: AppointmentStatus;
}

export const fetchAgenda = (
  o: string,
  params: AgendaParams,
  signal?: AbortSignal,
) =>
  api.get<{ timeZone: string; items: Appointment[] }>(
    `${base(o)}/appointments`,
    { query: { ...params }, signal },
  );

export interface SlotParams {
  professionalId: string;
  serviceId: string;
  day: string;
  exceptId?: string;
}

export const fetchSlots = (
  o: string,
  params: SlotParams,
  signal?: AbortSignal,
) =>
  api.get<{ timeZone: string; slots: Slot[] }>(
    `${base(o)}/appointments/availability`,
    { query: { ...params }, signal },
  );

export const fetchServices = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<AppointmentService>>(`${base(o)}/services`, {
    query: { ...params },
    signal,
  });

export interface ServiceBody {
  name?: string;
  durationMin?: number;
  price?: string;
  archived?: boolean;
}

export const saveService = (o: string, body: ServiceBody, id?: string) =>
  id
    ? api.patch<AppointmentService>(`${base(o)}/services/${id}`, { body })
    : api.post<AppointmentService>(`${base(o)}/services`, { body });

export const fetchProfessionals = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Professional>>(`${base(o)}/professionals`, {
    query: { ...params },
    signal,
  });

export interface ProfessionalBody {
  branchId?: string;
  name?: string;
  phone?: string | null;
  workStart?: string;
  workEnd?: string;
  workDays?: number[];
  archived?: boolean;
}

export const saveProfessional = (
  o: string,
  body: ProfessionalBody,
  id?: string,
) =>
  id
    ? api.patch<Professional>(`${base(o)}/professionals/${id}`, { body })
    : api.post<Professional>(`${base(o)}/professionals`, { body });

export interface BookingBody {
  customerId: string;
  professionalId: string;
  serviceId: string;
  startsAt: string;
  note?: string;
}

export const bookAppointment = (o: string, body: BookingBody) =>
  api.post<Appointment>(`${base(o)}/appointments`, { body });

export type AppointmentAction = 'confirm' | 'complete' | 'no-show';

export const moveAppointment = (
  o: string,
  id: string,
  action: AppointmentAction,
) =>
  api.post<Appointment>(`${base(o)}/appointments/${id}/${action}`, {
    body: {},
  });

export const chargeAppointment = (
  o: string,
  id: string,
  body: {
    methodId: string;
    amount?: string;
    discountRate?: string;
    reference?: string;
    cashSessionId: string;
  },
  idempotencyKey: string,
) =>
  api.post<Appointment>(`${base(o)}/appointments/${id}/charge`, {
    body,
    idempotencyKey,
  });

export const cancelAppointment = (o: string, id: string, reason?: string) =>
  api.post<Appointment>(`${base(o)}/appointments/${id}/cancel`, {
    body: reason ? { reason } : {},
  });

export const rescheduleAppointment = (
  o: string,
  id: string,
  startsAt: string,
) =>
  api.post<Appointment>(`${base(o)}/appointments/${id}/reschedule`, {
    body: { startsAt },
  });

export const remindAppointments = (o: string, day: string) =>
  api.post<{ sent: number; failed: number; day: string }>(
    `${base(o)}/appointments/reminders`,
    { body: { day } },
  );

/** Citas de un rango de días en Excel o CSV, vía BFF. */
export const appointmentsExportUrl = (
  o: string,
  range: { fromDay: string; toDay: string; professionalId?: string },
  format: 'csv' | 'xlsx',
) => {
  const params = new URLSearchParams({
    fromDay: range.fromDay,
    toDay: range.toDay,
  });
  if (range.professionalId) params.set('professionalId', range.professionalId);
  return `/api/bff${base(o)}/appointments-report/${format}?${params}`;
};
