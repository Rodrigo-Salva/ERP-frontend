'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import { formatQuantity } from '@/lib/money';
import { Badge } from '@/components/ui/data/badge';
import { fetchAbc, fetchProductInsights, type ProductEarning } from '../api';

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

/** Qué artículos hacen la mayor parte de las ventas, con su rotación y días de stock. */
function AbcSection({ days, branchId }: { days: string; branchId?: string }) {
  const { organizationId, money, locale } = useOrganization();
  const query = useQuery({
    queryKey: ['organizations', organizationId, 'abc', days, branchId],
    queryFn: ({ signal }) =>
      fetchAbc(organizationId, { days, branchId }, signal),
  });
  const tone = { A: 'success', B: 'warning', C: 'neutral' } as const;
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Análisis ABC</h3>
      <QueryState query={query}>
        {(r) =>
          r.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sin ventas en el período.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                A: {r.summary.a} artículos que hacen el 80 % de lo vendido · B:{' '}
                {r.summary.b} (el siguiente 15 %) · C: {r.summary.c} (el resto).
                Rotación = veces que vendiste tu stock actual en el período; los
                días de stock salen del ritmo de venta.
              </p>
              <Table>
                <THead>
                  <TR>
                    <TH>Clase</TH>
                    <TH>Artículo</TH>
                    <TH numeric>Vendido</TH>
                    <TH numeric>% del total</TH>
                    <TH numeric>En stock</TH>
                    <TH numeric>Rotación</TH>
                    <TH numeric>Días de stock</TH>
                  </TR>
                </THead>
                <tbody>
                  {r.items.map((p) => (
                    <TR key={p.variantId}>
                      <TD>
                        <Badge tone={tone[p.abc]}>{p.abc}</Badge>
                      </TD>
                      <TD>{p.name}</TD>
                      <TD numeric>{money(p.revenue)}</TD>
                      <TD numeric>{Number(p.share).toFixed(1)} %</TD>
                      <TD numeric>{formatQuantity(p.stock, locale)}</TD>
                      <TD numeric>
                        {p.rotation === null ? '—' : Number(p.rotation)}
                      </TD>
                      <TD numeric>
                        {p.daysOfStock === null ? '—' : Number(p.daysOfStock)}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </>
          )
        }
      </QueryState>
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
            <AbcSection days={days} branchId={branchId} />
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
