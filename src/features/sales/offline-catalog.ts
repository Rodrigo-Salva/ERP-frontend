import { ApiError } from '@/lib/api/errors';
import { fetchAllPages } from '@/lib/api/paging';
import { api } from '@/lib/api/client';
import type { Decimal, Page } from '@/lib/api/types';
import {
  addDecimal,
  divideDecimal,
  isDecimal,
  multiplyDecimal,
  roundDecimal,
  subtractDecimal,
} from '@/lib/decimal';
import {
  effectivePrice,
  isLineValid,
  promoSavings,
  type CartLine,
} from './cart';
import { isConnectionError } from './offline';
import type { VariantHit } from './types';

/** Copia local del catálogo para seguir vendiendo si se cae la conexión (se renueva cada 10 minutos). */
interface CatalogCache {
  savedAt: number;
  items: VariantHit[];
  taxRate: Decimal;
  taxIncluded: boolean;
  moneyPrecision: number;
}

const MAX_AGE_MS = 10 * 60 * 1000;
const MAX_ITEMS = 5000;
const storageKey = (o: string, w: string) => `tendio:offline-catalog:${o}:${w}`;

export function readCatalog(o: string, w: string): CatalogCache | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(storageKey(o, w)) ?? 'null',
    ) as CatalogCache | null;
    return value && Array.isArray(value.items) ? value : null;
  } catch {
    return null;
  }
}

/** Descarga el catálogo y los datos de impuesto; no hace nada si la copia es reciente. */
export async function refreshCatalog(
  o: string,
  w: string,
  force = false,
): Promise<void> {
  const current = readCatalog(o, w);
  if (!force && current && Date.now() - current.savedAt < MAX_AGE_MS) return;
  const [variants, settings] = await Promise.all([
    fetchAllPages<VariantHit>(`/organizations/${o}/variants`, {
      warehouseId: w,
    }),
    api.get<{
      taxRate: Decimal;
      taxIncluded: boolean;
      moneyPrecision: number;
    }>(`/organizations/${o}/settings`),
  ]);
  const cache: CatalogCache = {
    savedAt: Date.now(),
    items: variants.items.slice(0, MAX_ITEMS),
    taxRate: settings.taxRate,
    taxIncluded: settings.taxIncluded,
    moneyPrecision: settings.moneyPrecision,
  };
  try {
    localStorage.setItem(storageKey(o, w), JSON.stringify(cache));
  } catch {
    // Catálogo demasiado grande para el almacenamiento: no habrá búsqueda sin conexión.
  }
}

const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Búsqueda en la copia local: nombre, SKU o código de barras (de la unidad o de una presentación). */
export function searchLocal(
  o: string,
  w: string | undefined,
  q: string,
): Page<VariantHit> | null {
  if (!w) return null;
  const cache = readCatalog(o, w);
  if (!cache) return null;
  const needle = fold(q.trim());
  const items = cache.items
    .filter((v) =>
      [
        v.sku,
        v.barcode ?? '',
        v.name,
        v.product.name,
        ...(v.presentations ?? []).map((p) => p.barcode ?? ''),
      ].some((field) => fold(field).includes(needle)),
    )
    .slice(0, 20);
  return { items, page: 1, limit: 20 };
}

/** Igual que la búsqueda normal, pero sin conexión usa la copia local si existe. */
export async function withLocalFallback(
  o: string,
  w: string | undefined,
  q: string,
  online: () => Promise<Page<VariantHit>>,
): Promise<Page<VariantHit>> {
  try {
    return await online();
  } catch (error) {
    if (isConnectionError(error)) {
      const local = searchLocal(o, w, q);
      if (local) return local;
    }
    throw error instanceof ApiError || error instanceof Error
      ? error
      : new Error('No se pudo buscar');
  }
}

/** Total ESTIMADO de la venta (promociones, descuento por línea e impuesto) con la copia local. */
export function estimateTotal(
  cart: CartLine[],
  tax: { taxRate: Decimal; taxIncluded: boolean; moneyPrecision: number },
): Decimal {
  let net = '0';
  for (const line of cart) {
    if (!isLineValid(line)) continue;
    const base = subtractDecimal(
      multiplyDecimal(effectivePrice(line), line.quantity),
      promoSavings(line),
    );
    const rate = isDecimal(line.discountRate) ? line.discountRate : '0';
    const discount =
      divideDecimal(multiplyDecimal(base, rate), '100', 6) || '0';
    net = addDecimal(net, subtractDecimal(base, discount));
  }
  const total = tax.taxIncluded
    ? net
    : addDecimal(
        net,
        divideDecimal(multiplyDecimal(net, tax.taxRate), '100', 6) || '0',
      );
  return roundDecimal(total, tax.moneyPrecision);
}
