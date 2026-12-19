import { ApiError } from '@/lib/api/errors';
import { compareDecimal } from '@/lib/decimal';
import { newIdempotencyKey } from '@/lib/api/client';
import type { Decimal } from '@/lib/api/types';
import type { DraftBody } from './api';
import type { Sale } from './types';

/**
 * Ventas hechas sin conexión. Se guardan en este navegador y se envían solas al volver
 * Internet. No son un modo «sin servidor»: la pantalla del punto de venta debe estar
 * abierta cuando se cae la conexión, y el servidor recalcula precios, impuestos y stock al
 * sincronizar (por eso el total mostrado sin conexión es solo una estimación).
 */
export interface PendingSale {
  id: string;
  createdAt: string;
  /** Total estimado que vio el cajero sin conexión. */
  estimatedTotal: Decimal;
  draft: DraftBody;
  payment: { methodId: string; reference?: string };
  /** Clave de la confirmación: reintentar nunca cobra dos veces. */
  confirmKey: string;
  /** Borrador ya creado en el servidor (si se cayó la conexión a mitad de camino). */
  draftId?: string;
  /** Total oficial de ese borrador. */
  draftTotal?: Decimal;
  status: 'pending' | 'failed';
  error?: string;
  /** Aviso si el total real difirió del estimado. */
  note?: string;
}

const storageKey = (scope: string) => `tendio:offline-sales:${scope}`;

export function readPending(scope: string): PendingSale[] {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(storageKey(scope)) ?? '[]',
    );
    return Array.isArray(value)
      ? (value as PendingSale[]).filter(
          (s) => typeof s?.id === 'string' && s.draft && s.payment,
        )
      : [];
  } catch {
    return [];
  }
}

export function writePending(scope: string, sales: PendingSale[]): void {
  try {
    if (sales.length)
      localStorage.setItem(storageKey(scope), JSON.stringify(sales));
    else localStorage.removeItem(storageKey(scope));
  } catch {
    // Sin almacenamiento no se puede garantizar la cola; el aviso lo da quien llama.
  }
}

export function newPendingSale(
  input: Pick<PendingSale, 'draft' | 'payment' | 'estimatedTotal'>,
): PendingSale {
  return {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    confirmKey: newIdempotencyKey(),
    status: 'pending',
  };
}

/** Errores que significan «no hay conexión o el servidor no responde»: se reintenta luego. */
export function isConnectionError(error: unknown): boolean {
  return error instanceof ApiError && [0, 502, 503, 504].includes(error.status);
}

export interface SyncApi {
  createDraft(body: DraftBody): Promise<Sale>;
  confirm(
    draftId: string,
    payment: PendingSale['payment'],
    total: Decimal,
    key: string,
  ): Promise<Sale>;
}

export type SyncOutcome =
  | { kind: 'done'; sale: Sale; entry: PendingSale }
  | { kind: 'retry'; entry: PendingSale }
  | { kind: 'failed'; entry: PendingSale };

/** Envía una venta pendiente: crea el borrador, confirma con el total real y registra el resultado. */
export async function syncOne(
  entry: PendingSale,
  api: SyncApi,
): Promise<SyncOutcome> {
  let current = entry;
  try {
    let draftId = current.draftId;
    if (!draftId) {
      const draft = await api.createDraft(current.draft);
      draftId = draft.id;
      current = { ...current, draftId, draftTotal: draft.total };
      if (compareDecimal(draft.total, entry.estimatedTotal) !== 0)
        current.note = `El total real fue ${draft.total}; sin conexión se había mostrado ${entry.estimatedTotal}.`;
    }
    const total = current.draftTotal ?? current.estimatedTotal;
    const sale = await api.confirm(
      draftId,
      current.payment,
      total,
      current.confirmKey,
    );
    return { kind: 'done', sale, entry: current };
  } catch (error) {
    if (isConnectionError(error)) return { kind: 'retry', entry: current };
    return {
      kind: 'failed',
      entry: {
        ...current,
        status: 'failed',
        error:
          error instanceof Error ? error.message : 'No se pudo enviar la venta',
      },
    };
  }
}
