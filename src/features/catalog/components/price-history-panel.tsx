'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { api } from '@/lib/api/client';
import { formatQuantity } from '@/lib/money';
import type { Variant } from '../types';

interface History {
  changes: Array<{
    id: string;
    field: 'price' | 'cost';
    before: string;
    after: string;
    createdAt: string;
  }>;
  purchases: Array<{
    createdAt: string;
    quantity: string;
    unitCost: string;
    supplierName: string | null;
  }>;
}

/** Variación porcentual con un decimal, sin pasar por la aritmética del navegador. */
const change = (before: string, after: string) => {
  const from = Number(before);
  return from > 0 ? ((Number(after) - from) / from) * 100 : 0;
};
const percent = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;

export function PriceHistoryPanel({
  variant,
  onClose,
}: {
  variant: Variant;
  onClose: () => void;
}) {
  const { organizationId, money, dateTime, locale } = useOrganization();
  const query = useQuery({
    queryKey: ['organizations', organizationId, 'price-history', variant.id],
    queryFn: ({ signal }) =>
      api.get<History>(
        `/organizations/${organizationId}/variants/${variant.id}/price-history`,
        { signal },
      ),
  });
  return (
    <div className="space-y-4 rounded-md border border-border p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          Historial de {variant.name} ({variant.sku})
        </h3>
        <Button variant="outline" size="sm" onClick={onClose}>
          Volver
        </Button>
      </div>
      <QueryState query={query}>
        {(data) => (
          <>
            <SupplierComparison purchases={data.purchases} />
            <section>
              <h4 className="mb-1 text-sm font-medium">Lo que te cobraron</h4>
              {data.purchases.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aún no hay compras registradas.
                </p>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Fecha</TH>
                      <TH>Proveedor</TH>
                      <TH numeric>Cantidad</TH>
                      <TH numeric>Costo c/u</TH>
                      <TH>Cambio</TH>
                    </TR>
                  </THead>
                  <tbody>
                    {data.purchases.map((purchase, index) => {
                      // Contra la compra anterior (la fila de abajo).
                      const older = data.purchases[index + 1];
                      const delta = older
                        ? change(older.unitCost, purchase.unitCost)
                        : 0;
                      return (
                        <TR key={index}>
                          <TD>{dateTime(purchase.createdAt)}</TD>
                          <TD>{purchase.supplierName ?? '—'}</TD>
                          <TD numeric>
                            {formatQuantity(purchase.quantity, locale)}
                          </TD>
                          <TD numeric>{money(purchase.unitCost)}</TD>
                          <TD>
                            {older && delta !== 0 ? (
                              <Badge tone={delta > 0 ? 'danger' : 'success'}>
                                {delta > 0 ? 'Subió ' : 'Bajó '}
                                {percent(delta)}
                              </Badge>
                            ) : (
                              '—'
                            )}
                          </TD>
                        </TR>
                      );
                    })}
                  </tbody>
                </Table>
              )}
            </section>
            <section>
              <h4 className="mb-1 text-sm font-medium">
                Cambios de precio y costo
              </h4>
              {data.changes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Todavía no los has cambiado.
                </p>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Fecha</TH>
                      <TH>Qué</TH>
                      <TH numeric>Antes</TH>
                      <TH numeric>Ahora</TH>
                      <TH>Cambio</TH>
                    </TR>
                  </THead>
                  <tbody>
                    {data.changes.map((c) => (
                      <TR key={c.id}>
                        <TD>{dateTime(c.createdAt)}</TD>
                        <TD>{c.field === 'price' ? 'Precio' : 'Costo'}</TD>
                        <TD numeric>{money(c.before)}</TD>
                        <TD numeric>{money(c.after)}</TD>
                        <TD>{percent(change(c.before, c.after))}</TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              )}
            </section>
          </>
        )}
      </QueryState>
    </div>
  );
}

/** Último costo de cada proveedor, con el más barato marcado. Las compras vienen de la más nueva a la más vieja. */
function SupplierComparison({
  purchases,
}: {
  purchases: History['purchases'];
}) {
  const { money } = useOrganization();
  const last = new Map<string, string>();
  for (const p of purchases)
    if (p.supplierName && !last.has(p.supplierName))
      last.set(p.supplierName, p.unitCost);
  if (last.size < 2) return null;
  const rows = [...last].sort((a, b) => Number(a[1]) - Number(b[1]));
  return (
    <section>
      <h4 className="mb-1 text-sm font-medium">Comparar proveedores</h4>
      <ul className="divide-y divide-border text-sm">
        {rows.map(([name, cost], index) => (
          <li key={name} className="flex justify-between py-1">
            <span>
              {name}
              {index === 0 ? (
                <span className="ml-2 text-xs font-medium text-success">
                  el más barato
                </span>
              ) : null}
            </span>
            <span className="tabular-nums">{money(cost)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
