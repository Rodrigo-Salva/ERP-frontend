import type { Decimal } from '@/lib/api/types';

export type AppointmentStatus =
  'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface AppointmentService {
  id: string;
  name: string;
  durationMin: number;
  price: Decimal;
  archivedAt: string | null;
}

export interface Professional {
  id: string;
  branchId: string;
  name: string;
  phone: string | null;
  /** Hora local de la sede, "HH:MM". */
  workStart: string;
  workEnd: string;
  /** 0 = domingo … 6 = sábado. */
  workDays: number[];
  archivedAt: string | null;
}

export interface Appointment {
  id: string;
  branchId: string;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  professionalId: string;
  professionalName: string;
  serviceId: string;
  serviceName: string;
  price: Decimal;
  note: string | null;
  cancelReason: string | null;
  /** Cobro: nulos mientras la cita no se haya cobrado. */
  paidAt: string | null;
  paidAmount: Decimal | null;
  paymentMethodName: string | null;
  paymentReference: string | null;
  /** Recibo de la venta que generó el cobro; nulo si se cobró antes de existir las ventas de servicios. */
  saleId: string | null;
  folio: string | null;
  /** La venta se anuló o se devolvió completa. */
  refunded: boolean;
}

export interface Slot {
  startsAt: string;
  label: string;
}
