import type { Decimal } from '@/lib/api/types';
import { addDecimal } from '@/lib/decimal';

export type SaleStatus =
  'DRAFT' | 'CONFIRMED' | 'CANCELLED' | 'PARTIAL_RETURN' | 'RETURNED';

export interface SaleLine {
  id: string;
  variantId: string;
  sku: string;
  name: string;
  /** Unidades que contiene cada una vendida (1 si es la unidad). */
  factor?: Decimal;
  quantity: Decimal;
  returned: Decimal;
  price: Decimal;
  /** Solo lo reciben roles de gestión. */
  cost?: Decimal;
  discountRate: Decimal;
  gross: Decimal;
  discount: Decimal;
  tax: Decimal;
  /** Tasa (%) con la que se calculó la línea; las ventas antiguas no la traen. */
  taxRate?: Decimal;
  total: Decimal;
}

export interface SalePayment {
  id: string;
  methodId: string;
  methodName: string;
  isCash: boolean;
  amount: Decimal;
}

export interface Sale {
  id: string;
  branchId: string;
  warehouseId: string;
  cashSessionId: string;
  customerId: string | null;
  actorId: string;
  folio: string | null;
  status: SaleStatus;
  currency: string;
  moneyPrecision: number;
  taxRate: Decimal;
  taxIncluded: boolean;
  gross: Decimal;
  discount: Decimal;
  tax: Decimal;
  total: Decimal;
  change: Decimal;
  /** Parte del total que quedó como deuda del cliente. */
  credit?: Decimal;
  /** Propina cobrada con la venta; no entra en el total. */
  tip?: Decimal;
  storeSnapshot: { name?: string; branch?: string; address?: string | null };
  confirmedAt: string | null;
  createdAt: string;
  lines: SaleLine[];
  payments: SalePayment[];
}

export interface VariantHit {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  name: string;
  isDefault: boolean;
  price: Decimal;
  product: { name: string; unitId: string; imageUpdatedAt?: string | null };
  /** Existencias en el almacén consultado. */
  stock?: Decimal;
  wholesalePrice?: Decimal | null;
  wholesaleMinQty?: Decimal | null;
  promoQty?: Decimal | null;
  promoPrice?: Decimal | null;
  presentations?: Array<{
    id: string;
    name: string;
    factor: Decimal;
    price: Decimal;
    barcode: string | null;
  }>;
}

/** Lo que se puede agregar al carrito: la unidad o una de sus presentaciones. */
export interface SaleOption {
  variantId: string;
  productId?: string;
  imageVersion?: string | null;
  presentationId?: string;
  factor?: Decimal;
  sku: string;
  barcode: string | null;
  label: string;
  price: Decimal;
  stock?: Decimal;
  wholesalePrice?: Decimal;
  wholesaleMinQty?: Decimal;
  promoQty?: Decimal;
  promoPrice?: Decimal;
}

export interface Quote {
  id: string;
  folio: string;
  total: Decimal;
  createdAt: string;
  validUntil: string;
  /** Se llena al cobrar la venta que salió de esta cotización. */
  acceptedAt?: string | null;
  saleId?: string | null;
  customerId: string | null;
  customer?: { name: string } | null;
  lines: Array<{
    variantId: string;
    presentationId?: string;
    factor: Decimal;
    sku: string;
    name: string;
    quantity: Decimal;
    price: Decimal;
    discountRate: Decimal;
    total: Decimal;
  }>;
}

/** Texto del impuesto del documento: una tasa si todas coinciden, "varias tasas" si no. */
export const taxLabel = (sale: {
  taxRate: Decimal;
  taxIncluded: boolean;
  lines: Array<{ taxRate?: Decimal }>;
}): string => {
  const rates = new Set(
    sale.lines.map((l) => Number(l.taxRate ?? sale.taxRate)),
  );
  const rate =
    rates.size > 1
      ? 'varias tasas,'
      : `${[...rates][0] ?? Number(sale.taxRate)}%`;
  return `Impuestos (${rate} ${sale.taxIncluded ? 'incluidos' : 'agregados'})`;
};

/** Impuesto sumado por tasa; solo tiene sentido mostrarlo si hay más de una tasa. */
export const taxBreakdown = (sale: {
  taxRate: Decimal;
  lines: Array<{ taxRate?: Decimal; tax: Decimal }>;
}): Array<{ rate: number; tax: Decimal }> => {
  const byRate = new Map<number, Decimal>();
  for (const line of sale.lines) {
    const rate = Number(line.taxRate ?? sale.taxRate);
    byRate.set(rate, addDecimal(byRate.get(rate) ?? '0', line.tax));
  }
  return byRate.size > 1
    ? [...byRate]
        .sort(([a], [b]) => b - a)
        .map(([rate, tax]) => ({ rate, tax }))
    : [];
};

export const variantLabel = (v: VariantHit): string =>
  v.isDefault ? v.product.name : `${v.product.name} - ${v.name}`;

export const saleOptions = (v: VariantHit): SaleOption[] => {
  const unit = {
    variantId: v.id,
    productId: v.productId,
    imageVersion: v.product.imageUpdatedAt,
    sku: v.sku,
    barcode: v.barcode,
    label: variantLabel(v),
    price: v.price,
    stock: v.stock,
    wholesalePrice: v.wholesalePrice ?? undefined,
    wholesaleMinQty: v.wholesaleMinQty ?? undefined,
    promoQty: v.promoQty ?? undefined,
    promoPrice: v.promoPrice ?? undefined,
  };
  return [
    unit,
    ...(v.presentations ?? []).map((p) => ({
      ...unit,
      // El precio por mayor es de la unidad suelta.
      wholesalePrice: undefined,
      wholesaleMinQty: undefined,
      promoQty: undefined,
      promoPrice: undefined,
      presentationId: p.id,
      factor: p.factor,
      barcode: p.barcode,
      label: `${unit.label} (${p.name})`,
      price: p.price,
    })),
  ];
};

export const STATUS_LABELS: Record<SaleStatus, string> = {
  DRAFT: 'Borrador',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Anulada',
  PARTIAL_RETURN: 'Devolución parcial',
  RETURNED: 'Devuelta',
};
