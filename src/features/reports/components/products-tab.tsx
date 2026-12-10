'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import { formatQuantity } from '@/lib/money';
import { fetchProductInsights, type ProductEarning } from '../api';

function Earnings({
  title,
  items,
}: {
  title: string;
  items: ProductEarning[];
}) {
  const { money, locale } = useOrganization();
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">{title}</h3>
      {items.length ? (
        <Table>
          <THead>
            <TR>
              <TH>Artículo</TH>
              <TH numeric>Vendidas</TH>
              <TH numeric>Ganancia</TH>
              <TH numeric>Margen</TH>
            </TR>
          </THead>
          <tbody>
            {items.map((p) => (
              <TR key={p.variantId}>
                <TD>{p.name}</TD>
                <TD numeric>{formatQuantity(p.units, locale)}</TD>
                <TD numeric>{money(p.profit)}</TD>
                <TD numeric>{Number(p.margin).toFixed(1)} %</TD>
              </TR>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">
          Sin ventas en el período.
        </p>
      )}
    </section>
  );
}

/** Ganancia por producto y mercadería parada. Usa su propio período. */
export function ProductsTab({ branchId }: { branchId?: string }) {
  const { organizationId, money, locale } = useOrganization();
  const [days, setDays] = useState('30');
  const query = useQuery({
    queryKey: ['organizations', organizationId, 'insights', days, branchId],
    queryFn: ({ signal }) =>
      fetchProductInsights(organizationId, { days, branchId }, signal),
  });

  return (
    <div className="space-y-5">
      <div className="max-w-xs">
        <Select
          aria-label="Período de productos"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        >
          <option value="30">Últimos 30 días</option>
          <option value="60">Últimos 60 días</option>
          <option value="90">Últimos 90 días</option>
        </Select>
      </div>
      <QueryState query={query}>
        {(r) => (
          <div className="space-y-6">
            <Earnings title="Los que más ganancia dejan" items={r.best} />
            <Earnings title="Los de menor margen" items={r.weakest} />
            <section className="space-y-2">
              <h3 className="font-semibold">Sin vender en {r.days} días</h3>
              {r.idle.length ? (
                <>
                  <p className="text-sm">
                    {r.idleCount} artículos con {money(r.idleValue)} parados en
                    mercadería.
                  </p>
                  <Table>
                    <THead>
                      <TR>
                        <TH>Artículo</TH>
                        <TH numeric>En stock</TH>
                        <TH numeric>Dinero parado</TH>
                      </TR>
                    </THead>
                    <tbody>
                      {r.idle.map((p) => (
                        <TR key={p.variantId}>
                          <TD>{p.name}</TD>
                          <TD numeric>{formatQuantity(p.quantity, locale)}</TD>
                          <TD numeric>{money(p.value)}</TD>
                        </TR>
                      ))}
                    </tbody>
                  </Table>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Todo lo que tienes en stock se ha movido.
                </p>
              )}
            </section>
          </div>
        )}
      </QueryState>
    </div>
  );
}
