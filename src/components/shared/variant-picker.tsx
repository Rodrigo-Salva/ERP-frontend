'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api/client';
import type { Decimal, Page } from '@/lib/api/types';
import { multiplyDecimal } from '@/lib/decimal';
import { useDebounced } from '@/lib/hooks/use-debounced';
import { Input } from '@/components/ui/forms/input';
import { useToast } from '@/components/ui/overlays/toast';
import { CameraScanner } from './camera-scanner';
import { useOrganization } from '@/components/providers/organization-context';

export interface VariantRow {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  isDefault: boolean;
  price: Decimal;
  cost?: Decimal;
  product: { name: string };
  presentations?: Array<{
    id: string;
    name: string;
    factor: Decimal;
    barcode?: string | null;
    price?: Decimal;
  }>;
  stock?: Decimal;
}

export interface PickedVariant {
  id: string;
  sku: string;
  label: string;
  price: Decimal;
  cost?: Decimal;
  /** Lo que lee el escáner: código de barras o, para la unidad, el SKU. */
  code?: string;
  /** Si se eligió una caja o paquete en vez de la unidad. */
  presentationId?: string;
  factor?: Decimal;
  /** Existencias en el almacén pedido. */
  stock?: Decimal;
}

const trimZeros = (value: string) =>
  value.includes('.') ? value.replace(/\.?0+$/, '') : value;

const labelOf = (v: VariantRow) =>
  v.isDefault ? v.product.name : `${v.product.name} - ${v.name}`;

/** Opciones elegibles de cada artículo: la unidad y, si se pide, sus cajas o paquetes. */
export function toOptions(rows: VariantRow[], withPresentations: boolean) {
  return rows.flatMap((v): PickedVariant[] => {
    const unit = {
      id: v.id,
      sku: v.sku,
      label: labelOf(v),
      price: v.price,
      cost: v.cost,
      stock: v.stock,
      code: v.barcode ?? v.sku,
    };
    return [
      unit,
      ...(withPresentations ? (v.presentations ?? []) : []).map((p) => ({
        ...unit,
        label: `${unit.label} (${p.name})`,
        // El costo de una caja es el de sus unidades.
        cost: v.cost ? trimZeros(multiplyDecimal(v.cost, p.factor)) : undefined,
        price: p.price ?? unit.price,
        code: p.barcode ?? undefined,
        presentationId: p.id,
        factor: p.factor,
      })),
    ];
  });
}

/** Buscador de artículos por nombre, SKU o código de barras para formularios. */
export function VariantPicker({
  onPick,
  placeholder = 'Buscar artículo por nombre, SKU o código',
  id,
  withPresentations = false,
  warehouseId,
}: {
  onPick: (variant: PickedVariant) => void;
  placeholder?: string;
  id?: string;
  /** Ofrece también cajas y paquetes; el resto de formularios trabaja en unidades. */
  withPresentations?: boolean;
  warehouseId?: string;
}) {
  const { organizationId } = useOrganization();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const results = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'variant-picker',
      q,
      warehouseId,
    ],
    queryFn: ({ signal }) =>
      api.get<Page<VariantRow>>(`/organizations/${organizationId}/variants`, {
        query: { q, limit: 10, warehouseId },
        signal,
      }),
    enabled: q.length > 0,
    select: (page) => page.items,
    staleTime: 15_000,
  });

  const options = toOptions(results.data ?? [], withPresentations);

  /** Un código leído con la cámara: se busca y, si coincide exacto, se elige sin más pasos. */
  async function scanned(code: string) {
    try {
      const page = await queryClient.fetchQuery({
        queryKey: [
          'organizations',
          organizationId,
          'variant-picker',
          code,
          warehouseId,
        ],
        queryFn: ({ signal }) =>
          api.get<Page<VariantRow>>(
            `/organizations/${organizationId}/variants`,
            { query: { q: code, limit: 10, warehouseId }, signal },
          ),
        staleTime: 15_000,
      });
      const hit = toOptions(page.items, withPresentations).find(
        (o) => o.code === code || o.sku === code,
      );
      if (hit) onPick(hit);
      else toast.error(`No hay un artículo con el código ${code}`);
    } catch {
      toast.error('No se pudo buscar el código. Inténtalo de nuevo.');
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="absolute top-3 left-3 size-4 text-muted-foreground"
          />
          <Input
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            aria-label="Buscar artículo"
            className="pl-9"
          />
        </div>
        <CameraScanner onCode={(code) => void scanned(code)} label="Escanear" />
      </div>
      {q ? (
        <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border">
          {options.length ? (
            options.map((option) => (
              <li key={`${option.id}:${option.presentationId ?? ''}`}>
                <button
                  type="button"
                  className="w-full p-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    onPick(option);
                    setText('');
                  }}
                >
                  <span className="font-medium">{option.label}</span>{' '}
                  <span className="text-xs text-muted-foreground">
                    {option.sku}
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="p-2 text-sm text-muted-foreground">
              {results.isFetching ? 'Buscando…' : 'Sin resultados'}
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
