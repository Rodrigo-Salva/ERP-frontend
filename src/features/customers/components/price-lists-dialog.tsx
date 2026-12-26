'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Input } from '@/components/ui/forms/input';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import type { Page } from '@/lib/api/types';

export interface PriceList {
  id: string;
  name: string;
  itemCount?: number;
}

interface ListItem {
  variantId: string;
  sku: string;
  name: string;
  regularPrice: string;
  price: string;
}

interface VariantFound {
  id: string;
  sku: string;
  name: string;
  isDefault: boolean;
  price: string;
  product: { name: string };
}

export const priceListsKey = (o: string) =>
  ['organizations', o, 'price-lists'] as const;
export const fetchPriceLists = (o: string, signal?: AbortSignal) =>
  api.get<{ items: PriceList[] }>(`/organizations/${o}/price-lists`, {
    signal,
  });

const isPrice = (value: string) => /^\d{1,12}(\.\d{1,4})?$/.test(value.trim());

/** Listas de precios: cada una fija el precio de algunos artículos para quien la tenga. */
export function PriceListsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<PriceList | null>(null);
  const query = useQuery({
    queryKey: priceListsKey(organizationId),
    queryFn: ({ signal }) => fetchPriceLists(organizationId, signal),
    enabled: open,
  });
  const create = useApiMutation({
    mutationFn: () =>
      api.post<PriceList>(`/organizations/${organizationId}/price-lists`, {
        body: { name: name.trim() },
      }),
    invalidate: [priceListsKey(organizationId)],
    successMessage: 'Lista creada',
    onSuccess: () => setName(''),
  });
  const archive = useApiMutation({
    mutationFn: (list: PriceList) =>
      api.patch<unknown>(
        `/organizations/${organizationId}/price-lists/${list.id}`,
        { body: { archived: true } },
      ),
    invalidate: [priceListsKey(organizationId)],
    successMessage: 'Lista archivada',
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        setEditing(null);
        onClose();
      }}
      title="Listas de precios"
      className="w-[min(94vw,40rem)]"
    >
      {editing ? (
        <ListEditor list={editing} onBack={() => setEditing(null)} />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Una lista fija el precio de ciertos artículos. Se la das a un
            cliente o a un grupo y paga esos precios; lo que no esté en la lista
            se cobra normal.
          </p>
          <div className="flex gap-2">
            <Input
              aria-label="Nombre de la lista"
              placeholder="Ej.: Distribuidores, Empleados"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              onClick={() => create.mutate()}
              disabled={!name.trim() || create.isPending}
            >
              Crear lista
            </Button>
          </div>
          <QueryState query={query}>
            {(data) =>
              data.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aún no hay listas.
                </p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {data.items.map((list) => (
                    <li
                      key={list.id}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <span>
                        <span className="font-medium">{list.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {list.itemCount ?? 0} artículos con precio propio
                        </span>
                      </span>
                      <span className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Precios de ${list.name}`}
                          onClick={() => setEditing(list)}
                        >
                          Precios
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Archivar ${list.name}`}
                          disabled={archive.isPending}
                          onClick={() => archive.mutate(list)}
                        >
                          Archivar
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryState>
        </div>
      )}
    </Dialog>
  );
}

function ListEditor({ list, onBack }: { list: PriceList; onBack: () => void }) {
  const { organizationId, money } = useOrganization();
  const base = `/organizations/${organizationId}/price-lists/${list.id}`;
  const [search, setSearch] = useState('');
  // Precios escritos que aún no se guardan, por artículo.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const itemsKey = [...priceListsKey(organizationId), list.id, 'items'];
  const items = useQuery({
    queryKey: itemsKey,
    queryFn: ({ signal }) =>
      api.get<{ items: ListItem[] }>(`${base}/items`, { signal }),
  });
  const found = useQuery({
    queryKey: ['organizations', organizationId, 'variant-pick', search.trim()],
    queryFn: ({ signal }) =>
      api.get<Page<VariantFound>>(`/organizations/${organizationId}/variants`, {
        query: { q: search.trim(), limit: 8 },
        signal,
      }),
    enabled: search.trim().length >= 2,
  });
  const save = useApiMutation({
    mutationFn: (rows: Array<{ variantId: string; price: string | null }>) =>
      api.patch<unknown>(`${base}/items`, { body: { items: rows } }),
    invalidate: [priceListsKey(organizationId)],
    successMessage: 'Precios guardados',
    onSuccess: () => setDraft({}),
  });

  const pending = Object.entries(draft);
  const pendingValid = pending.every(([, price]) => isPrice(price));
  const label = (v: VariantFound) =>
    v.isDefault ? v.product.name : `${v.product.name} - ${v.name}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Precios de «{list.name}»</h3>
        <Button variant="outline" size="sm" onClick={onBack}>
          Volver
        </Button>
      </div>

      <div className="space-y-2">
        <Input
          aria-label="Buscar artículo para la lista"
          placeholder="Buscar artículo por nombre o SKU"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {found.data?.items.length ? (
          <ul className="divide-y divide-border rounded-md border border-border text-sm">
            {found.data.items.map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5"
              >
                <span>
                  {label(v)}{' '}
                  <span className="text-xs text-muted-foreground">
                    {v.sku} · normal {money(v.price)}
                  </span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Agregar ${label(v)}`}
                  onClick={() => {
                    setDraft((d) => ({ ...d, [v.id]: d[v.id] ?? '' }));
                    setSearch('');
                  }}
                >
                  Agregar
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <QueryState query={items}>
        {(data) => {
          const saved = new Set(data.items.map((i) => i.variantId));
          const added = pending.filter(([id]) => !saved.has(id));
          return data.items.length === 0 && added.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              La lista aún no tiene artículos.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {data.items.map((item) => (
                <li
                  key={item.variantId}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <span>
                    {item.name}
                    <span className="block text-xs text-muted-foreground">
                      {item.sku} · normal {money(item.regularPrice)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Input
                      aria-label={`Precio de ${item.name}`}
                      inputMode="decimal"
                      className="w-28 text-right"
                      value={
                        draft[item.variantId] ?? String(Number(item.price))
                      }
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          [item.variantId]: e.target.value,
                        }))
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Quitar ${item.name}`}
                      disabled={save.isPending}
                      onClick={() =>
                        save.mutate([
                          { variantId: item.variantId, price: null },
                        ])
                      }
                    >
                      Quitar
                    </Button>
                  </span>
                </li>
              ))}
              {added.map(([id, price]) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <span className="text-muted-foreground">
                    Artículo nuevo: escribe su precio
                  </span>
                  <Input
                    aria-label="Precio del artículo nuevo"
                    inputMode="decimal"
                    className="w-28 text-right"
                    value={price}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [id]: e.target.value }))
                    }
                  />
                </li>
              ))}
            </ul>
          );
        }}
      </QueryState>

      <div className="flex justify-end">
        <Button
          disabled={pending.length === 0 || !pendingValid || save.isPending}
          onClick={() =>
            save.mutate(
              pending.map(([variantId, price]) => ({
                variantId,
                price: price.trim(),
              })),
            )
          }
        >
          Guardar precios
        </Button>
      </div>
    </div>
  );
}
