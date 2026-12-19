'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { ClientPaged } from '@/components/ui/data/client-paged';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { formatQuantity } from '@/lib/money';
import { useWarehouses } from '@/lib/queries/reference';

interface Suggestion {
  variantId: string;
  sku: string;
  name: string;
  quantity: string;
  sold: string;
  pending: string;
  suggested: string;
  supplierId: string | null;
  supplierName: string | null;
  unitCost: string;
}

export function RestockPanel() {
  const { organizationId, locale } = useOrganization();
  const warehouses = useWarehouses(organizationId);
  const [chosen, setChosen] = useState('');
  const [days, setDays] = useState('30');
  const warehouseId = chosen || (warehouses.data?.[0]?.id ?? '');
  const query = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'inventory',
      'restock',
      warehouseId,
      days,
    ],
    queryFn: ({ signal }) =>
      api.get<Suggestion[]>(
        `/organizations/${organizationId}/inventory/restock`,
        { query: { warehouseId, days }, signal },
      ),
    enabled: warehouseId !== '',
  });
  const quantity = (value: string) => formatQuantity(value, locale);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <div className="w-56">
          <Select
            aria-label="Almacén"
            value={warehouseId}
            onChange={(e) => setChosen(e.target.value)}
          >
            {warehouses.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-56">
          <Select
            aria-label="Período de ventas"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          >
            <option value="7">Para cubrir 7 días</option>
            <option value="15">Para cubrir 15 días</option>
            <option value="30">Para cubrir 30 días</option>
            <option value="90">Para cubrir 90 días</option>
          </Select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Sugerido = vendido en el período + stock mínimo − existencias − ya
        pedido.
      </p>
      {warehouseId === '' ? (
        <EmptyBlock title="No hay almacenes" />
      ) : (
        <QueryState
          query={query}
          isEmpty={(d) => d.length === 0}
          empty={
            <EmptyBlock
              title="No hace falta comprar"
              description="Las existencias y lo pedido cubren las ventas del período."
            />
          }
        >
          {(all) => (
            <div className="space-y-3">
              <OrderButtons
                key={`${warehouseId}:${days}`}
                warehouseId={warehouseId}
                items={all}
              />
              <ClientPaged items={all}>
                {(items) => (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Artículo</TH>
                        <TH>Proveedor</TH>
                        <TH numeric>Existencias</TH>
                        <TH numeric>Vendido</TH>
                        <TH numeric>Ya pedido</TH>
                        <TH numeric>Comprar</TH>
                      </TR>
                    </THead>
                    <tbody>
                      {items.map((item) => (
                        <TR key={item.variantId}>
                          <TD>
                            <span className="font-medium">{item.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {item.sku}
                            </span>
                          </TD>
                          <TD>{item.supplierName ?? '—'}</TD>
                          <TD numeric>{quantity(item.quantity)}</TD>
                          <TD numeric>{quantity(item.sold)}</TD>
                          <TD numeric>{quantity(item.pending)}</TD>
                          <TD numeric>
                            <strong>{quantity(item.suggested)}</strong>
                          </TD>
                        </TR>
                      ))}
                    </tbody>
                  </Table>
                )}
              </ClientPaged>
            </div>
          )}
        </QueryState>
      )}
    </div>
  );
}

/** Un borrador de compra por proveedor, con lo sugerido y el último costo. */
function OrderButtons({
  warehouseId,
  items,
}: {
  warehouseId: string;
  items: Suggestion[];
}) {
  const { organizationId } = useOrganization();
  const [created, setCreated] = useState<string[]>([]);
  const suppliers = new Map<string, { name: string; items: Suggestion[] }>();
  for (const item of items) {
    if (!item.supplierId) continue;
    const group = suppliers.get(item.supplierId) ?? {
      name: item.supplierName ?? '',
      items: [],
    };
    group.items.push(item);
    suppliers.set(item.supplierId, group);
  }
  const mutation = useApiMutation({
    mutationFn: (supplierId: string) =>
      api.post<unknown>(`/organizations/${organizationId}/purchase-orders`, {
        body: {
          warehouseId,
          supplierId,
          // Una orden admite hasta 100 artículos.
          lines: suppliers
            .get(supplierId)!
            .items.slice(0, 100)
            .map((i) => ({
              variantId: i.variantId,
              quantity: i.suggested,
              unitCost: i.unitCost,
            })),
        },
      }),
    invalidate: [['organizations', organizationId, 'purchases']],
    successMessage: 'Borrador creado: revísalo y envíalo en Compras',
    onSuccess: (_, supplierId) => setCreated((all) => [...all, supplierId]),
  });
  const pending = [...suppliers.keys()].filter((id) => !created.includes(id));
  async function createAll() {
    for (const id of pending) {
      try {
        await mutation.mutateAsync(id);
      } catch {
        return; // el aviso de error ya lo muestra la mutación
      }
    }
  }
  if (suppliers.size === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {pending.length > 1 ? (
        <Button onClick={() => void createAll()} disabled={mutation.isPending}>
          Crear las {pending.length} órdenes
        </Button>
      ) : null}
      {[...suppliers].map(([id, group]) => (
        <Button
          key={id}
          variant="outline"
          onClick={() => mutation.mutate(id)}
          disabled={mutation.isPending || created.includes(id)}
        >
          {created.includes(id)
            ? `Orden creada: ${group.name}`
            : `Crear orden para ${group.name} (${group.items.length})`}
        </Button>
      ))}
    </div>
  );
}
