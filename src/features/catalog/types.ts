import type { Decimal } from '@/lib/api/types';

export interface Product {
  id: string;
  variantId: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  unitId: string;
  sku: string;
  barcode: string | null;
  price: Decimal;
  /** Solo lo reciben roles de gestión. */
  cost?: Decimal;
  lowStockThreshold: Decimal;
  /** Impuesto propio en %; null usa el general de la tienda. */
  taxRate: Decimal | null;
  /** Cuándo se cambió la foto; vacío si no tiene. */
  imageUpdatedAt?: string | null;
  archivedAt: string | null;
}

export interface Presentation {
  id: string;
  name: string;
  factor: Decimal;
  price: Decimal;
  barcode: string | null;
  archivedAt: string | null;
}

export interface Variant {
  presentations?: Presentation[];
  wholesalePrice?: Decimal | null;
  wholesaleMinQty?: Decimal | null;
  promoQty?: Decimal | null;
  promoPrice?: Decimal | null;
  /** Sale como botón en el punto de venta. */
  favorite?: boolean;
  id: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  isDefault: boolean;
  price: Decimal;
  cost?: Decimal;
  archivedAt: string | null;
}
