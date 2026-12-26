import { api, newIdempotencyKey } from '@/lib/api/client';
import type { Decimal, ListParams, Page } from '@/lib/api/types';
import type { Quote, Sale, VariantHit } from './types';

const base = (o: string) => `/organizations/${o}`;

export const salesKey = (o: string, params?: ListParams) =>
  ['organizations', o, 'sales', params ?? {}] as const;
export const saleKey = (o: string, id: string) =>
  ['organizations', o, 'sale', id] as const;

export const searchVariants = (
  o: string,
  q: string,
  warehouseId?: string,
  signal?: AbortSignal,
) =>
  api.get<Page<VariantHit>>(`${base(o)}/variants`, {
    query: { q, limit: 20, warehouseId },
    signal,
  });

export const fetchFavorites = (
  o: string,
  warehouseId?: string,
  signal?: AbortSignal,
) =>
  api.get<Page<VariantHit>>(`${base(o)}/variants`, {
    query: { favorite: 'true', limit: 30, warehouseId },
    signal,
  });

export const variantSearchKey = (o: string) =>
  ['organizations', o, 'variant-search'] as const;

export interface DraftBody {
  warehouseId: string;
  cashSessionId: string;
  customerId?: string;
  couponCode?: string;
  /** Descuento de monto fijo sobre toda la venta; el servidor lo reparte entre las líneas. */
  totalDiscount?: string;
  /** Cotización de la que sale la venta; queda aceptada al cobrarla. */
  quoteId?: string;
  /** PIN de un encargado que aprueba un descuento que el cajero no puede dar. */
  approvalPin?: string;
  lines: Array<{
    variantId: string;
    presentationId?: string;
    quantity: string;
    discountRate: string;
  }>;
}

export const createDraft = (o: string, body: DraftBody) =>
  api.post<Sale>(`${base(o)}/sales`, { body });

export const quotesKey = (o: string) => ['organizations', o, 'quotes'] as const;

export const createQuote = (
  o: string,
  body: Omit<DraftBody, 'cashSessionId'>,
) => api.post<Quote>(`${base(o)}/quotes`, { body });

export const fetchQuotes = (o: string, signal?: AbortSignal) =>
  api.get<Page<Quote>>(`${base(o)}/quotes`, {
    query: { limit: 20 },
    signal,
  });

export const sendQuoteWhatsapp = (o: string, id: string) =>
  api.post<{ sent: boolean }>(`${base(o)}/quotes/${id}/whatsapp`, { body: {} });

export const confirmSale = (
  o: string,
  id: string,
  payments: Array<{ methodId: string; amount: Decimal; reference?: string }>,
  expectedTotal: Decimal,
  idempotencyKey = newIdempotencyKey(),
  credit = false,
  rewards?: Decimal,
  layawayId?: string,
  tip?: Decimal,
  giftCard?: { code: string; amount: Decimal },
) =>
  api.post<Sale>(`${base(o)}/sales/${id}/confirm`, {
    body: {
      payments,
      expectedTotal,
      ...(credit ? { credit } : {}),
      ...(rewards ? { rewards } : {}),
      ...(layawayId ? { layawayId } : {}),
      ...(tip ? { tip } : {}),
      ...(giftCard ? { giftCard } : {}),
    },
    idempotencyKey,
  });

export const cancelSale = (
  o: string,
  id: string,
  body: {
    reason: string;
    methodId?: string;
    cashSessionId?: string;
    restock?: boolean;
    approvalPin?: string;
  },
  idempotencyKey = newIdempotencyKey(),
) =>
  api.post<unknown>(`${base(o)}/sales/${id}/cancel`, { body, idempotencyKey });

export const returnSale = (
  o: string,
  id: string,
  body: {
    methodId: string;
    cashSessionId?: string;
    reason: string;
    lines: Array<{ lineId: string; quantity: string; restock: boolean }>;
  },
  idempotencyKey = newIdempotencyKey(),
) =>
  api.post<unknown>(`${base(o)}/sales/${id}/returns`, { body, idempotencyKey });

export const fetchSales = (
  o: string,
  params: ListParams & { customerId?: string },
  signal?: AbortSignal,
) => api.get<Page<Sale>>(`${base(o)}/sales`, { query: { ...params }, signal });

export const fetchSale = (o: string, id: string, signal?: AbortSignal) =>
  api.get<Sale>(`${base(o)}/sales/${id}`, { signal });

export const fetchReceipt = (o: string, id: string, signal?: AbortSignal) =>
  api.get<Sale>(`${base(o)}/sales/${id}/receipt`, { signal });

export const fetchCombos = (o: string, signal?: AbortSignal) =>
  api.get<Array<{ id: string; name: string; price: string }>>(
    `${base(o)}/combos`,
    { signal },
  );

/** Saldo de puntos del cliente que se está atendiendo. */
export const fetchRewards = (
  o: string,
  customerId: string,
  signal?: AbortSignal,
) =>
  api.get<{ rewards: { balance: Decimal } }>(
    `${base(o)}/customers/${customerId}/profile`,
    { signal },
  );

export interface Layaway {
  id: string;
  customerId: string;
  customerName: string;
  total: Decimal;
  deposited: Decimal;
  balance: Decimal;
  dueDate: string | null;
  note: string | null;
  delivery: boolean;
  address: string | null;
  onTheWayAt: string | null;
  createdAt: string;
  lines: Array<{
    variantId: string;
    presentationId: string | null;
    quantity: string;
    discountRate: string;
    sku: string;
    name: string;
    price: Decimal;
  }>;
}

export const layawaysKey = (o: string) =>
  ['organizations', o, 'layaways'] as const;

export const fetchLayaways = (o: string, signal?: AbortSignal) =>
  api.get<Page<Layaway>>(`${base(o)}/layaways`, {
    query: { limit: 50 },
    signal,
  });

export const createLayaway = (
  o: string,
  body: object,
  idempotencyKey: string,
) => api.post<unknown>(`${base(o)}/layaways`, { body, idempotencyKey });

export const depositLayaway = (
  o: string,
  id: string,
  body: object,
  idempotencyKey: string,
) =>
  api.post<unknown>(`${base(o)}/layaways/${id}/deposits`, {
    body,
    idempotencyKey,
  });

export const cancelLayaway = (
  o: string,
  id: string,
  body: object,
  idempotencyKey: string,
) =>
  api.post<unknown>(`${base(o)}/layaways/${id}/cancel`, {
    body,
    idempotencyKey,
  });

export const dispatchLayaway = (o: string, id: string) =>
  api.post<unknown>(`${base(o)}/layaways/${id}/dispatch`, { body: {} });

export interface CatalogOrder {
  id: string;
  customerName: string;
  phone: string;
  note: string | null;
  total: Decimal;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
  lines: Array<{ name: string; quantity: number; price: Decimal }>;
}
export const catalogOrdersKey = (o: string) =>
  ['organizations', o, 'catalog-orders'] as const;
export const fetchCatalogOrders = (o: string, signal?: AbortSignal) =>
  api.get<{ items: CatalogOrder[] }>(`${base(o)}/catalog-orders`, { signal });
export const decideCatalogOrder = (
  o: string,
  id: string,
  action: 'accept' | 'reject',
) =>
  api.post<CatalogOrder>(`${base(o)}/catalog-orders/${id}/${action}`, {
    body: {},
  });

export interface GiftCard {
  id: string;
  code: string;
  initialAmount: Decimal;
  balance: Decimal;
  expiresAt: string | null;
  expired: boolean;
  createdAt: string;
}

export const lookupGiftCard = (o: string, code: string) =>
  api.get<GiftCard>(
    `${base(o)}/gift-cards/by-code/${encodeURIComponent(code)}`,
  );
