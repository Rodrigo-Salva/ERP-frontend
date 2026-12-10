'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Printable } from '@/components/shared/printable';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { DatePicker } from '@/components/ui/forms/date-picker';
import { api } from '@/lib/api/client';
import { formatQuantity } from '@/lib/money';
import { fetchReport, reportKey, type SalesReport } from '../api';

interface Row {
  label: string;
  value: string;
}

function Block({ title, rows }: { title: string; rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <dl className="divide-y divide-border text-sm">
        {rows.map((row, index) => (
          <div key={index} className="flex justify-between gap-3 py-1">
            <dt>{row.label}</dt>
            <dd className="font-medium tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Todo lo de un día en una sola hoja, para revisar o imprimir al cerrar. */
export function DayTab({
  branchId,
  today,
}: {
  branchId?: string;
  today: string;
}) {
  const { organizationId, name, money, locale } = useOrganization();
  const [day, setDay] = useState(today);
  const filters = { branchId, fromDay: day, toDay: day };
  const sales = useQuery({
    queryKey: reportKey(organizationId, 'sales', filters),
    queryFn: ({ signal }) =>
      fetchReport<SalesReport>(organizationId, 'sales', filters, signal),
  });
  const expiring = useQuery({
    queryKey: ['organizations', organizationId, 'inventory', 'day', branchId],
    queryFn: ({ signal }) =>
      api.get<{
        items: Array<{ name: string; expiresOn: string; quantity: string }>;
      }>(`/organizations/${organizationId}/inventory/expiring`, {
        query: { days: 7, branchId },
        signal,
      }),
    enabled: day === today,
  });
  const date = day.split('-').reverse().join('/');

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="max-w-xs">
        <DatePicker
          aria-label="Día del resumen"
          value={day}
          onChange={(value) => setDay(value || today)}
          today={today}
          max={today}
        />
      </div>
      <QueryState query={sales}>
        {(r) => {
          const summary = (
            <div className="space-y-4">
              <header>
                <h2 className="text-lg font-semibold">{name}</h2>
                <p className="text-sm">Resumen del {date}</p>
              </header>
              <Block
                title="Ventas"
                rows={[
                  { label: 'Número de ventas', value: String(r.saleCount) },
                  { label: 'Total vendido', value: money(r.salesTotal) },
                  { label: 'Devoluciones', value: money(r.returnsTotal) },
                  { label: 'Ventas netas', value: money(r.netTotal) },
                  ...(r.credit !== undefined
                    ? [{ label: 'Fiado en el día', value: money(r.credit) }]
                    : []),
                ]}
              />
              <Block
                title="Cómo te pagaron"
                rows={(r.byMethod ?? []).map((m) => ({
                  label: m.method,
                  value: money(String(m.total)),
                }))}
              />
              <Block
                title="Ganancia"
                rows={[
                  ...(r.profit !== undefined
                    ? [{ label: 'Ganancia bruta', value: money(r.profit) }]
                    : []),
                  ...(r.expenses !== undefined
                    ? [{ label: 'Gastos', value: money(r.expenses) }]
                    : []),
                  ...(r.netProfit !== undefined
                    ? [{ label: 'Ganancia neta', value: money(r.netProfit) }]
                    : []),
                ]}
              />
              <Block
                title="Lo más vendido"
                rows={r.topProducts.slice(0, 5).map((p) => ({
                  label: p.name,
                  value: formatQuantity(p.grossQuantity ?? '0', locale),
                }))}
              />
              {day === today ? (
                <Block
                  title="Vence en los próximos 7 días"
                  rows={(expiring.data?.items ?? []).slice(0, 10).map((i) => ({
                    label: i.name,
                    value: i.expiresOn.split('-').reverse().join('/'),
                  }))}
                />
              ) : null}
            </div>
          );
          return (
            <Printable copy={summary}>
              <Card>{summary}</Card>
            </Printable>
          );
        }}
      </QueryState>
    </div>
  );
}
