import type { Decimal } from '@/lib/api/types';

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
