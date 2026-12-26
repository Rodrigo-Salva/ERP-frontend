import { api } from '@/lib/api/client';
import type { Customer, ListParams, Page } from '@/lib/api/types';

const base = (o: string) => `/organizations/${o}/customers`;

export const customersPrefix = (o: string) =>
  ['organizations', o, 'customers'] as const;
export const customersKey = (o: string, params?: unknown) =>
  [...customersPrefix(o), params ?? {}] as const;

export const fetchCustomers = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) => api.get<Page<Customer>>(base(o), { query: { ...params }, signal });

export interface CustomerBody {
  name?: string;
  email?: string | null;
  phone?: string | null;
  consent?: true;
  archived?: boolean;
  creditLimit?: string | null;
  discountRate?: string;
  wholesale?: boolean;
  groupId?: string | null;
  priceListId?: string | null;
  whatsappOptIn?: boolean;
  birthday?: string | null;
}

export interface Account {
  balance: string;
  creditLimit: string | null;
  entries: Array<{
    id: string;
    kind: 'SALE' | 'RETURN' | 'PAYMENT' | 'VOID';
    /** Solo en abonos: ya tiene su anulación. */
    voided?: boolean;
    at: string;
    detail: string;
    amount: string;
  }>;
}

export const fetchAccount = (o: string, id: string, signal?: AbortSignal) =>
  api.get<Account>(`${base(o)}/${id}/account`, { signal });

export const voidPayment = (
  o: string,
  id: string,
  paymentId: string,
  body: { cashSessionId: string; reason: string },
  idempotencyKey: string,
) =>
  api.post<unknown>(`${base(o)}/${id}/payments/${paymentId}/void`, {
    body,
    idempotencyKey,
  });

export const payAccount = (
  o: string,
  id: string,
  body: { amount: string; methodId: string; cashSessionId: string },
  idempotencyKey: string,
) => api.post<unknown>(`${base(o)}/${id}/payments`, { body, idempotencyKey });

export const saveCustomer = (o: string, body: CustomerBody, id?: string) =>
  id
    ? api.patch<Customer>(`${base(o)}/${id}`, { body })
    : api.post<Customer>(base(o), { body });

export interface PaymentPlan {
  id: string;
  createdAt: string;
  installments: Array<{
    dueOn: string;
    amount: string;
    status: 'PAID' | 'PENDING' | 'OVERDUE';
  }>;
}
export const fetchPaymentPlan = (
  o: string,
  customerId: string,
  signal?: AbortSignal,
) =>
  api.get<{ plan: PaymentPlan | null }>(
    `${base(o)}/${customerId}/payment-plan`,
    { signal },
  );
export const createPaymentPlan = (
  o: string,
  customerId: string,
  installments: Array<{ dueOn: string; amount: string }>,
) =>
  api.post<{ id: string }>(`${base(o)}/${customerId}/payment-plan`, {
    body: { installments },
  });
