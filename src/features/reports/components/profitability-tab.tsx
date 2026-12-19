'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import {
  fetchCashProjection,
  fetchProfitability,
  insightExportUrl,
  type Profitability,
} from '../api';

function Rows({
  title,
  head,
  rows,
}: {
  title: string;
  head: string;
  rows: Array<{
    name: string;
    sales: number;
    revenue: string;
    profit: string;
    margin: string;
  }>;
}) {
  const { money } = useOrganization();
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">{title}</h3>
      {rows.length ? (
        <Table>
          <THead>
            <TR>
              <TH>{head}</TH>
              <TH numeric>Ventas</TH>
              <TH numeric>Ingresos</TH>
              <TH numeric>Ganancia</TH>
              <TH numeric>Margen</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((r) => (
              <TR key={r.name}>
                <TD>{r.name}</TD>
                <TD numeric>{r.sales}</TD>
                <TD numeric>{money(r.revenue)}</TD>
                <TD numeric>{money(r.profit)}</TD>
                <TD numeric>{Number(r.margin).toFixed(1)} %</TD>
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

const byName = (p: Profitability) => ({
  customers: p.customers.map((c) => ({ ...c, name: c.name })),
  categories: p.categories.map((c) => ({ ...c, name: c.category })),
});

/** Cuánto deja cada cliente y categoría, y cómo se ve la caja del próximo mes. */
export function ProfitabilityTab({ branchId }: { branchId?: string }) {
  const { organizationId, money } = useOrganization();
  const [days, setDays] = useState('30');
  const profit = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'profitability',
      days,
      branchId,
    ],
    queryFn: ({ signal }) =>
      fetchProfitability(organizationId, { days, branchId }, signal),
  });
  const projection = useQuery({
    queryKey: ['organizations', organizationId, 'cash-projection', branchId],
    queryFn: ({ signal }) =>
      fetchCashProjection(organizationId, branchId, signal),
  });
  return (
    <div className="space-y-6">
      <QueryState query={projection}>
        {(p) => (
          <Card className="space-y-3">
            <h3 className="font-semibold">Proyección de caja a 30 días</h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <Item label="En cajas abiertas" value={money(p.inOpenDrawers)} />
              <Item
                label="Te deben los clientes"
                value={money(p.receivables)}
              />
              <Item
                label="Gastos fijos por pagar este mes"
                value={money(p.fixedExpensesPending)}
              />
              <Item
                label="Venta diaria promedio"
                value={money(p.dailySalesAverage)}
              />
              <Item
                label="Venta esperada en 30 días"
                value={money(p.expectedSales30d)}
              />
              <Item
                label="Venta esperada menos gastos fijos"
                value={money(p.expectedAfterFixedExpenses)}
              />
            </dl>
            <p className="text-xs text-muted-foreground">
              Es una estimación con el ritmo de los últimos 30 días. No
              descuenta compras de mercadería ni imprevistos.
            </p>
          </Card>
        )}
      </QueryState>
      <div className="max-w-xs">
        <Select
          aria-label="Período de rentabilidad"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        >
          <option value="30">Últimos 30 días</option>
          <option value="60">Últimos 60 días</option>
          <option value="90">Últimos 90 días</option>
        </Select>
      </div>
      <div className="flex flex-wrap gap-2">
        {(['profitability', 'cash-projection'] as const).map((report) =>
          (['xlsx', 'csv'] as const).map((format) => (
            <a
              key={`${report}-${format}`}
              href={insightExportUrl(organizationId, report, format, {
                days,
                branchId,
              })}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted"
            >
              {format === 'xlsx' ? (
                <FileSpreadsheet aria-hidden className="size-4" />
              ) : (
                <Download aria-hidden className="size-4" />
              )}
              {report === 'profitability' ? 'Rentabilidad' : 'Proyección'}{' '}
              {format === 'xlsx' ? 'Excel' : 'CSV'}
            </a>
          )),
        )}
      </div>
      <QueryState query={profit}>
        {(p) => {
          const view = byName(p);
          return (
            <div className="space-y-6">
              <Rows
                title="Por categoría"
                head="Categoría"
                rows={view.categories}
              />
              <Rows title="Por cliente" head="Cliente" rows={view.customers} />
            </div>
          );
        }}
      </QueryState>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold">{value}</dd>
    </div>
  );
}
