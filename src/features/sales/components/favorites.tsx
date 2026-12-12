'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { ProductThumb } from '@/components/shared/product-thumb';
import { fetchFavorites, variantSearchKey } from '../api';
import { saleOptions, type SaleOption } from '../types';

/** Botones grandes con lo que más se vende: se agregan sin buscar ni escanear. */
export function Favorites({
  warehouseId,
  onPick,
}: {
  warehouseId?: string;
  onPick: (option: SaleOption) => void;
}) {
  const { organizationId, money } = useOrganization();
  const favorites = useQuery({
    queryKey: [...variantSearchKey(organizationId), 'favorites', warehouseId],
    queryFn: ({ signal }) =>
      fetchFavorites(organizationId, warehouseId, signal),
    staleTime: 15_000,
  });
  const options = (favorites.data?.items ?? []).map((v) => saleOptions(v)[0]!);
  if (!options.length) return null;
  return (
    <section aria-label="Favoritos">
      <h3 className="mb-2 text-sm font-medium">Favoritos</h3>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((option) => (
          <li key={option.variantId}>
            <button
              type="button"
              onClick={() => onPick(option)}
              className="flex h-full w-full flex-col justify-between gap-1 rounded-xl border border-border bg-card p-3 text-left hover:bg-muted"
            >
              {option.productId && option.imageVersion ? (
                <ProductThumb
                  productId={option.productId}
                  version={option.imageVersion}
                  className="mb-1 h-16 w-full"
                />
              ) : null}
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-sm tabular-nums text-muted-foreground">
                {money(option.price)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
