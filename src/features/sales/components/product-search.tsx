'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ScanBarcode, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { ProductThumb } from '@/components/shared/product-thumb';
import { Input } from '@/components/ui/forms/input';
import { useToast } from '@/components/ui/overlays/toast';
import { formatQuantity } from '@/lib/money';
import { searchVariants, variantSearchKey } from '../api';
import { withLocalFallback } from '../offline-catalog';
import { useVariantSearch } from '../hooks';
import { saleOptions, type SaleOption } from '../types';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { Favorites } from './favorites';

interface ProductSearchProps {
  onPick: (option: SaleOption) => void;
  /** Almacén del que se vende; con él se muestran las existencias. */
  warehouseId?: string;
}

/**
 * Búsqueda por nombre, SKU o código de barras. Los lectores de código se comportan como
 * teclado y terminan con Enter: si el texto coincide exactamente con un código o SKU, el
 * artículo se agrega al instante.
 */
export function ProductSearch({ onPick, warehouseId }: ProductSearchProps) {
  const { organizationId, money, locale } = useOrganization();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const results = useVariantSearch(organizationId, text, warehouseId);

  function pick(option: SaleOption) {
    onPick(option);
    setText('');
    input.current?.focus();
  }

  async function addByCode(code: string) {
    const q = code.trim();
    if (!q) return;
    const page = await queryClient.fetchQuery({
      queryKey: [...variantSearchKey(organizationId), q, warehouseId],
      queryFn: ({ signal }) =>
        withLocalFallback(organizationId, warehouseId, q, () =>
          searchVariants(organizationId, q, warehouseId, signal),
        ),
      staleTime: 15_000,
      networkMode: 'always',
    });
    const options = page.items.flatMap(saleOptions);
    // El código identifica una opción; el SKU, siempre la unidad.
    const exact = options.filter(
      (o) =>
        o.barcode === q ||
        (!o.presentationId && o.sku.toLowerCase() === q.toLowerCase()),
    );
    const only =
      exact.length === 1
        ? exact[0]
        : options.length === 1
          ? options[0]
          : undefined;
    if (only) pick(only);
    // Si no hay una coincidencia clara, quedan los resultados a la vista.
    else setText(q);
  }

  const add = (code: string) =>
    void addByCode(code).catch((error: unknown) =>
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo buscar el artículo. Intenta nuevamente.',
      ),
    );

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          aria-hidden
          className="absolute top-3 left-3 size-4 text-muted-foreground"
        />
        <Input
          ref={input}
          data-pos-search
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add(text);
            }
          }}
          placeholder="Buscar o escanear código de barras"
          aria-label="Buscar artículo"
          className="h-12 pl-10"
        />
      </div>
      <CameraScanner onCode={add} />
      {text.trim() ? (
        <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto rounded-md border border-border bg-card">
          {results.error ? (
            <li role="alert" className="p-4 text-sm text-danger">
              {results.error.message}
            </li>
          ) : results.isFetching && !results.data ? (
            <li className="p-3 text-sm text-muted-foreground">Buscando…</li>
          ) : results.data && results.data.length > 0 ? (
            results.data.flatMap(saleOptions).map((option) => (
              <li key={`${option.variantId}:${option.presentationId ?? ''}`}>
                <button
                  type="button"
                  onClick={() => pick(option)}
                  className="flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-muted"
                >
                  {option.productId ? (
                    <ProductThumb
                      productId={option.productId}
                      version={option.imageVersion}
                    />
                  ) : null}
                  <span className="mr-auto">
                    <span className="block font-medium">{option.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {option.sku}
                      {option.barcode ? ` · ${option.barcode}` : ''}
                      {option.stock === undefined
                        ? ''
                        : /[1-9]/.test(option.stock) &&
                            !option.stock.startsWith('-')
                          ? ` · Stock: ${formatQuantity(option.stock, locale)}`
                          : ' · Sin stock'}
                    </span>
                  </span>
                  <span className="tabular-nums">{money(option.price)}</span>
                </button>
              </li>
            ))
          ) : results.data ? (
            <li className="p-3 text-sm text-muted-foreground">
              Sin resultados
            </li>
          ) : null}
        </ul>
      ) : (
        <Favorites warehouseId={warehouseId} onPick={pick} />
      )}
      {text.trim() ? null : (
        <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center">
          <div>
            <ScanBarcode
              aria-hidden
              className="mx-auto mb-4 size-9 text-muted-foreground"
            />
            <p className="text-sm font-medium">Encuentra el próximo artículo</p>
            <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground">
              Busca por nombre o SKU, o escanea el código de barras para
              añadirlo a la venta.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
