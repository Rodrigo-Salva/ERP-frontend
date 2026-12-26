import { api } from '@/lib/api/client';
import type { Decimal, Page } from '@/lib/api/types';

export type ReportType =
  'sales' | 'inventory' | 'movements' | 'cash' | 'purchases' | 'expenses';

export interface ReportFilters {
  branchId?: string;
  /** Días completos (AAAA-MM-DD): el backend los interpreta en la zona de la tienda. */
  fromDay?: string;
  toDay?: string;
}

import type { Series } from '@/components/charts/series';

export interface SalesReport {
  daily?: Series;
  byMethod?: Array<{ method: string; total: number }>;
  saleCount: number;
  gross: Decimal;
  discount: Decimal;
  /** Lo vendido al fiado. */
  credit?: Decimal;
  /** Propinas cobradas; no forman parte de las ventas. */
  tips?: Decimal;
  salesTotal: Decimal;
  returnsTotal: Decimal;
  netTax: Decimal;
  /** Impuesto cobrado por tasa, antes de descontar devoluciones. */
  taxByRate?: Array<{ rate: Decimal; tax: Decimal; total: Decimal }>;
  netTotal: Decimal;
  netSalesExcludingTax: Decimal;
  /** Solo para roles que ven costos. */
  cost?: Decimal;
  profit?: Decimal;
  /** No vienen al filtrar por usuario. */
  expenses?: Decimal;
  netProfit?: Decimal;
  averageTicket: Decimal;
  topProducts: Array<{
    variantId: string;
    sku: string;
    name: string;
    grossQuantity: Decimal | null;
    total: Decimal | null;
  }>;
}

export interface InventoryReport {
  items: Array<{
    id: string;
    sku: string | null;
    name: string | null;
    warehouseName: string | null;
    quantity: Decimal;
    value: Decimal;
  }>;
  valuation: Decimal;
  topByValue?: Array<{ sku: string | null; name: string; value: number }>;
  page: number;
  limit: number;
}

export interface MovementRow {
  id: string;
  kind: string;
  reason: string;
  delta: Decimal;
  createdAt: string;
  sku: string | null;
  name: string | null;
  warehouseName: string | null;
  unitCost?: Decimal;
}

export interface CashRow {
  id: string;
  createdAt: string;
  closedAt: string | null;
  opening: Decimal;
  expected: Decimal | null;
  counted: Decimal | null;
  difference: Decimal | null;
}

export interface PurchaseRow {
  id: string;
  createdAt: string;
  purchaseOrderId: string;
  lines: Array<{ lineId: string; quantity: Decimal; unitCost: Decimal }>;
  total: Decimal;
}

export interface ExpenseReport {
  byCategory?: Array<{ category: string; total: number }>;
  items: Array<{
    id: string;
    occurredAt: string;
    description: string;
    categoryId: string;
    amount: Decimal;
  }>;
  total: Decimal;
  page: number;
  limit: number;
}

const base = (o: string) => `/organizations/${o}/reports`;

export const reportKey = (o: string, type: ReportType, params: unknown) =>
  ['organizations', o, 'reports', type, params] as const;

export function fetchReport<T>(
  o: string,
  type: ReportType,
  params: ReportFilters & { page?: number; limit?: number },
  signal?: AbortSignal,
) {
  return api.get<T>(`${base(o)}/${type}`, { query: { ...params }, signal });
}

export const fetchPagedReport = <T>(
  o: string,
  type: ReportType,
  params: ReportFilters & { page?: number; limit?: number },
  signal?: AbortSignal,
) => fetchReport<Page<T>>(o, type, params, signal);

/** URL de exportación (CSV o Excel) en el BFF: el navegador descarga con la cookie de sesión. */
export function exportUrl(
  o: string,
  type: ReportType,
  filters: ReportFilters,
  format: 'csv' | 'xlsx',
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) params.set(key, value);
  const text = params.toString();
  return `/api/bff${base(o)}/${type}/${format}${text ? `?${text}` : ''}`;
}

export interface ProductEarning {
  variantId: string;
  sku: string;
  name: string;
  units: Decimal;
  revenue: Decimal;
  profit: Decimal;
  margin: Decimal;
}

export interface ProductInsights {
  days: number;
  best: ProductEarning[];
  weakest: ProductEarning[];
  idle: Array<{
    variantId: string;
    sku: string;
    name: string;
    quantity: Decimal;
    value: Decimal;
  }>;
  idleCount: number;
  idleValue: Decimal;
}

export const fetchProductInsights = (
  o: string,
  query: { days: string; branchId?: string },
  signal?: AbortSignal,
) =>
  api.get<ProductInsights>(`/organizations/${o}/product-insights`, {
    query: { days: query.days, branchId: query.branchId || undefined },
    signal,
  });

export interface AbcReport {
  days: number;
  items: Array<{
    variantId: string;
    sku: string;
    name: string;
    abc: 'A' | 'B' | 'C';
    revenue: Decimal;
    share: Decimal;
    units: Decimal;
    stock: Decimal;
    rotation: Decimal | null;
    daysOfStock: Decimal | null;
  }>;
  summary: { a: number; b: number; c: number };
}

export const fetchAbc = (
  o: string,
  query: { days: string; branchId?: string },
  signal?: AbortSignal,
) =>
  api.get<AbcReport>(`/organizations/${o}/abc`, {
    query: { days: query.days, branchId: query.branchId || undefined },
    signal,
  });

export interface Profitability {
  days: number;
  customers: Array<{
    customerId: string | null;
    name: string;
    sales: number;
    revenue: Decimal;
    profit: Decimal;
    margin: Decimal;
  }>;
  categories: Array<{
    category: string;
    sales: number;
    revenue: Decimal;
    profit: Decimal;
    margin: Decimal;
  }>;
}
export const fetchProfitability = (
  o: string,
  query: { days: string; branchId?: string },
  signal?: AbortSignal,
) =>
  api.get<Profitability>(`/organizations/${o}/profitability`, {
    query: { days: query.days, branchId: query.branchId || undefined },
    signal,
  });

export interface CashProjection {
  inOpenDrawers: Decimal;
  receivables: Decimal;
  fixedExpensesPending: Decimal;
  fixedExpensesMonthly: Decimal;
  dailySalesAverage: Decimal;
  expectedSales30d: Decimal;
  expectedAfterFixedExpenses: Decimal;
}
export const fetchCashProjection = (
  o: string,
  branchId?: string,
  signal?: AbortSignal,
) =>
  api.get<CashProjection>(`/organizations/${o}/cash-projection`, {
    query: { branchId: branchId || undefined },
    signal,
  });

/** Descarga (Excel o CSV) de rentabilidad o de la proyección de caja, vía BFF. */
export function insightExportUrl(
  o: string,
  report: 'profitability' | 'cash-projection',
  format: 'csv' | 'xlsx',
  query: { days?: string; branchId?: string },
): string {
  const params = new URLSearchParams();
  if (query.days && report === 'profitability') params.set('days', query.days);
  if (query.branchId) params.set('branchId', query.branchId);
  const text = params.toString();
  return `/api/bff/organizations/${o}/${report}/${format}${text ? `?${text}` : ''}`;
}
