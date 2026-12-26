import type { Decimal } from '@/lib/api/types';

export interface SalesSummary {
  byMethod?: Array<{ method: string; total: number }>;
  saleCount: number;
  gross: Decimal;
  discount: Decimal;
  salesTotal: Decimal;
  returnsTotal: Decimal;
  netTax: Decimal;
  netTotal: Decimal;
  netSalesExcludingTax: Decimal;
  averageTicket: Decimal;
  topProducts: Array<{
    variantId: string;
    sku: string;
    name: string;
    grossQuantity: Decimal | null;
    total: Decimal | null;
  }>;
}

import type { Series } from '@/components/charts/series';

/** Lo operativo del día. Asistencia y producción solo llegan a quien gestiona. */
export interface Operations {
  appointments: {
    today: number;
    pending: number;
    completed: number;
    unpaid: number;
    next: {
      startsAt: string;
      customerName: string;
      serviceName: string;
      professionalName: string;
    } | null;
  };
  deliveries: { pending: number; assigned: number; onTheWay: number };
  attendance: {
    employees: number;
    present: number;
    absent: number;
    justified: number;
    notMarked: number;
    late: number;
  } | null;
  production: { runsToday: number; unitsToday: Decimal } | null;
  /** Lo que se debe a proveedores; solo llega a quien gestiona. */
  payables: {
    total: Decimal;
    overdue: Decimal;
    suppliers: number;
    overdueSuppliers: number;
  } | null;
}

export interface DashboardData {
  operations?: Operations;
  trend?: Series;
  period: { from: string; to: string };
  timeZone: string;
  /** Metas de Configuración con lo vendido; null si no hay meta. */
  goals?: {
    daily: { goal: Decimal; sold: Decimal } | null;
    monthly: { goal: Decimal; sold: Decimal } | null;
  };
  sales: SalesSummary;
  openCashSessions: number;
  lowStockAlerts: number;
}
