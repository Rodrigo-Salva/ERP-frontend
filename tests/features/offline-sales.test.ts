import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import {
  isConnectionError,
  newPendingSale,
  readPending,
  syncOne,
  writePending,
  type SyncApi,
} from '@/features/sales/offline';
import {
  estimateTotal,
  searchLocal,
  withLocalFallback,
} from '@/features/sales/offline-catalog';
import type { Sale, VariantHit } from '@/features/sales/types';

const draftBody = {
  warehouseId: 'w1',
  cashSessionId: 'c1',
  lines: [{ variantId: 'v1', quantity: '2', discountRate: '0' }],
};
const pending = () =>
  newPendingSale({
    draft: draftBody,
    payment: { methodId: 'm1' },
    estimatedTotal: '20.00',
  });
const sale = (total: string) => ({ id: 'd1', total }) as unknown as Sale;

describe('cola de ventas sin conexión', () => {
  beforeEach(() => localStorage.clear());

  it('guarda y recupera las ventas por tienda', () => {
    const entry = pending();
    writePending('org1', [entry]);
    expect(readPending('org1')).toHaveLength(1);
    expect(readPending('org2')).toEqual([]);
    writePending('org1', []);
    expect(localStorage.getItem('tendio:offline-sales:org1')).toBeNull();
  });

  it('ignora datos dañados', () => {
    localStorage.setItem('tendio:offline-sales:org1', '{no es json');
    expect(readPending('org1')).toEqual([]);
  });

  it('distingue los errores de conexión', () => {
    expect(isConnectionError(new ApiError(0, 'x'))).toBe(true);
    expect(isConnectionError(new ApiError(502, 'x'))).toBe(true);
    expect(isConnectionError(new ApiError(409, 'x'))).toBe(false);
    expect(isConnectionError(new Error('x'))).toBe(false);
  });

  it('envía: crea el borrador y confirma con el total real y la clave guardada', async () => {
    const entry = pending();
    const api: SyncApi = {
      createDraft: vi.fn().mockResolvedValue(sale('21.00')),
      confirm: vi.fn().mockResolvedValue(sale('21.00')),
    };
    const outcome = await syncOne(entry, api);
    expect(outcome.kind).toBe('done');
    expect(api.confirm).toHaveBeenCalledWith(
      'd1',
      { methodId: 'm1' },
      '21.00',
      entry.confirmKey,
    );
    expect(outcome.entry.note).toContain('21.00'); // el total difirió del estimado
  });

  it('sin diferencia de total no deja aviso', async () => {
    const api: SyncApi = {
      createDraft: vi.fn().mockResolvedValue(sale('20')),
      confirm: vi.fn().mockResolvedValue(sale('20')),
    };
    expect((await syncOne(pending(), api)).entry.note).toBeUndefined();
  });

  it('si se cae la conexión, reintenta y reanuda en la confirmación sin crear otro borrador', async () => {
    const entry = pending();
    const api: SyncApi = {
      createDraft: vi.fn().mockResolvedValue(sale('20.00')),
      confirm: vi
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sin conexión'))
        .mockResolvedValue(sale('20.00')),
    };
    const first = await syncOne(entry, api);
    expect(first.kind).toBe('retry');
    expect(first.entry.draftId).toBe('d1');
    const second = await syncOne(first.entry, api);
    expect(second.kind).toBe('done');
    expect(api.createDraft).toHaveBeenCalledTimes(1);
    // La misma clave en ambos intentos: no se cobra dos veces.
    const keys = vi.mocked(api.confirm).mock.calls.map((c) => c[3]);
    expect(new Set(keys).size).toBe(1);
  });

  it('un rechazo del servidor marca la venta como fallida con el motivo', async () => {
    const api: SyncApi = {
      createDraft: vi
        .fn()
        .mockRejectedValue(new ApiError(409, 'No hay stock suficiente')),
      confirm: vi.fn(),
    };
    const outcome = await syncOne(pending(), api);
    expect(outcome.kind).toBe('failed');
    expect(outcome.entry).toMatchObject({
      status: 'failed',
      error: 'No hay stock suficiente',
    });
    expect(api.confirm).not.toHaveBeenCalled();
  });
});

const variant = (id: string, name: string, sku: string, barcode?: string) =>
  ({
    id,
    productId: `p-${id}`,
    sku,
    barcode: barcode ?? null,
    name,
    isDefault: true,
    price: '10.00',
    product: { name, unitId: 'u' },
  }) as VariantHit;

describe('catálogo local', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'tendio:offline-catalog:o:w',
      JSON.stringify({
        savedAt: Date.now(),
        items: [
          variant('1', 'Leche Gloria', 'LEC-1', '7750001'),
          variant('2', 'Azúcar rubia', 'AZU-1'),
        ],
        taxRate: '18',
        taxIncluded: true,
        moneyPrecision: 2,
      }),
    );
  });

  it('busca por nombre sin importar tildes, por SKU y por código de barras', () => {
    expect(searchLocal('o', 'w', 'azucar')?.items.map((v) => v.id)).toEqual([
      '2',
    ]);
    expect(searchLocal('o', 'w', 'lec-1')?.items.map((v) => v.id)).toEqual([
      '1',
    ]);
    expect(searchLocal('o', 'w', '7750001')?.items.map((v) => v.id)).toEqual([
      '1',
    ]);
    expect(searchLocal('o', 'w', 'zzz')?.items).toEqual([]);
    expect(searchLocal('o', 'otro', 'leche')).toBeNull(); // sin copia de ese almacén
  });

  it('sin conexión usa la copia local; con otro error, lo propaga', async () => {
    const offline = () => Promise.reject(new ApiError(0, 'Sin conexión'));
    expect(
      (await withLocalFallback('o', 'w', 'leche', offline)).items,
    ).toHaveLength(1);
    await expect(
      withLocalFallback('o', 'sin-copia', 'leche', offline),
    ).rejects.toThrow('Sin conexión');
    await expect(
      withLocalFallback('o', 'w', 'leche', () =>
        Promise.reject(new ApiError(403, 'Sin permiso')),
      ),
    ).rejects.toThrow('Sin permiso');
  });

  it('estima el total con descuento, promoción e impuesto', () => {
    const line = {
      variantId: 'v',
      sku: 's',
      name: 'n',
      price: '10.00',
      quantity: '3',
      discountRate: '10',
    };
    // 30 − 10 % = 27,00; con impuesto incluido el total no cambia.
    expect(
      estimateTotal([line], {
        taxRate: '18',
        taxIncluded: true,
        moneyPrecision: 2,
      }),
    ).toBe('27.00');
    // Con impuesto agregado: 27 × 1,18 = 31,86.
    expect(
      estimateTotal([line], {
        taxRate: '18',
        taxIncluded: false,
        moneyPrecision: 2,
      }),
    ).toBe('31.86');
    // Promoción: 3 por 20 → ahorra 10 sobre 30.
    expect(
      estimateTotal(
        [{ ...line, discountRate: '0', promoQty: '3', promoPrice: '20' }],
        { taxRate: '0', taxIncluded: true, moneyPrecision: 2 },
      ),
    ).toBe('20.00');
  });
});
