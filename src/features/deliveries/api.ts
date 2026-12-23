import { api } from '@/lib/api/client';
import type { ListParams, Page } from '@/lib/api/types';
import type { Courier, Delivery, DeliveryEvent, DeliveryStage } from './types';

const base = (o: string) => `/organizations/${o}`;

export const deliveriesPrefix = (o: string) =>
  ['organizations', o, 'deliveries'] as const;
export const boardKey = (o: string, params?: unknown) =>
  [...deliveriesPrefix(o), 'board', params ?? {}] as const;
export const couriersKey = (o: string, params?: unknown) =>
  [...deliveriesPrefix(o), 'couriers', params ?? {}] as const;
export const timelineKey = (o: string, id: string) =>
  [...deliveriesPrefix(o), 'timeline', id] as const;

export interface BoardParams {
  courierId?: string;
  stage?: DeliveryStage;
}

export const fetchBoard = (
  o: string,
  params: BoardParams,
  signal?: AbortSignal,
) =>
  api.get<{ items: Delivery[] }>(`${base(o)}/deliveries`, {
    query: { ...params },
    signal,
  });

export const fetchCouriers = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Courier>>(`${base(o)}/couriers`, {
    query: { ...params },
    signal,
  });

export interface CourierBody {
  name?: string;
  phone?: string | null;
  archived?: boolean;
}

export const saveCourier = (o: string, body: CourierBody, id?: string) =>
  id
    ? api.patch<Courier>(`${base(o)}/couriers/${id}`, { body })
    : api.post<Courier>(`${base(o)}/couriers`, { body });

export const assignDelivery = (o: string, id: string, courierId: string) =>
  api.post<unknown>(`${base(o)}/deliveries/${id}/assign`, {
    body: { courierId },
  });

/** Marca "en camino"; es la misma acción del separado a domicilio. */
export const dispatchDelivery = (o: string, id: string) =>
  api.post<unknown>(`${base(o)}/layaways/${id}/dispatch`, { body: {} });

export const failDelivery = (o: string, id: string, reason: string) =>
  api.post<unknown>(`${base(o)}/deliveries/${id}/fail`, { body: { reason } });

export const fetchTimeline = (o: string, id: string, signal?: AbortSignal) =>
  api.get<{ items: DeliveryEvent[] }>(`${base(o)}/deliveries/${id}/events`, {
    signal,
  });
