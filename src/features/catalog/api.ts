import { api } from '@/lib/api/client';
import { fetchAllPages } from '@/lib/api/paging';
import type { Category, ListParams, Page, Unit } from '@/lib/api/types';
import type { Product, Variant } from './types';

const base = (o: string) => `/organizations/${o}`;

export interface ProductParams extends ListParams {
  categoryId?: string;
}

export const productsKey = (o: string, params?: ProductParams) =>
  ['organizations', o, 'products', params ?? {}] as const;
export const productsPrefix = (o: string) =>
  ['organizations', o, 'products'] as const;
export const variantsKey = (o: string, productId: string) =>
  ['organizations', o, 'product-variants', productId] as const;

export const fetchProducts = (
  o: string,
  params: ProductParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Product>>(`${base(o)}/products`, {
    query: { ...params },
    signal,
  });

export interface ProductBody {
  name?: string;
  sku?: string;
  barcode?: string | null;
  unitId?: string;
  categoryId?: string | null;
  description?: string | null;
  cost?: string;
  price?: string;
  lowStockThreshold?: string;
  /** Impuesto propio en %; null usa el general de la tienda. */
  taxRate?: string | null;
}

export const createProduct = (o: string, body: ProductBody) =>
  api.post<Product>(`${base(o)}/products`, { body });

export const savePresentation = (
  o: string,
  productId: string,
  variantId: string,
  body: object,
  id?: string,
) => {
  const path = `${base(o)}/products/${productId}/variants/${variantId}/presentations`;
  return id
    ? api.patch<unknown>(`${path}/${id}`, { body })
    : api.post<unknown>(path, { body });
};

export interface PriceChange {
  count: number;
  samples: Array<{ sku: string; name: string; before: string; after: string }>;
}

export const changePrices = (
  o: string,
  body: object,
  idempotencyKey?: string,
) =>
  api.post<PriceChange>(`${base(o)}/products/bulk-price`, {
    body,
    idempotencyKey,
  });

export const importProducts = (
  o: string,
  body: { warehouseId?: string; rows: object[] },
  idempotencyKey: string,
) =>
  api.post<{ created: number }>(`${base(o)}/products/import`, {
    body,
    idempotencyKey,
  });

export const updateProduct = (o: string, id: string, body: ProductBody) =>
  api.patch<Product>(`${base(o)}/products/${id}`, { body });

export const setProductArchived = (o: string, id: string, archived: boolean) =>
  api.post<Product>(
    `${base(o)}/products/${id}/${archived ? 'archive' : 'restore'}`,
    {
      body: {},
    },
  );

export const fetchVariants = (
  o: string,
  productId: string,
  signal?: AbortSignal,
) =>
  fetchAllPages<Variant>(
    `${base(o)}/products/${productId}/variants`,
    {},
    signal,
  );

export interface VariantBody {
  promoQty?: string | null;
  promoPrice?: string | null;
  name?: string;
  sku?: string;
  barcode?: string | null;
  price?: string;
  cost?: string;
  archived?: boolean;
  favorite?: boolean;
}

export const createVariant = (
  o: string,
  productId: string,
  body: VariantBody,
) => api.post<Variant>(`${base(o)}/products/${productId}/variants`, { body });

export const updateVariant = (
  o: string,
  productId: string,
  id: string,
  body: VariantBody,
) =>
  api.patch<Variant>(`${base(o)}/products/${productId}/variants/${id}`, {
    body,
  });

// Categorías y unidades comparten la misma forma de operaciones.
export type TaxonomyKind = 'categories' | 'units';

export const fetchTaxonomy = <T extends Category | Unit>(
  o: string,
  kind: TaxonomyKind,
  params: ListParams,
  signal?: AbortSignal,
) => api.get<Page<T>>(`${base(o)}/${kind}`, { query: { ...params }, signal });

export const createTaxonomy = (
  o: string,
  kind: TaxonomyKind,
  body: Record<string, unknown>,
) => api.post<Category | Unit>(`${base(o)}/${kind}`, { body });

export const updateTaxonomy = (
  o: string,
  kind: TaxonomyKind,
  id: string,
  body: Record<string, unknown>,
) => api.patch<Category | Unit>(`${base(o)}/${kind}/${id}`, { body });

export const setTaxonomyArchived = (
  o: string,
  kind: TaxonomyKind,
  id: string,
  archived: boolean,
) =>
  api.post<Category | Unit>(
    `${base(o)}/${kind}/${id}/${archived ? 'archive' : 'restore'}`,
    {
      body: {},
    },
  );
