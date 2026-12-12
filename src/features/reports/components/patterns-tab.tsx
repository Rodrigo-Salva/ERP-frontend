'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChartCard } from '@/components/charts/chart-card';
import { ColumnChart } from '@/components/charts/column-chart';
import { useOrganization } from '@/components/providers/organization-context';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/data/badge';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import { api } from '@/lib/api/client';

interface Patterns {
  hours: Array<{ hour: number; sales: number; total: string }>;
  weekdays: Array<{ day: number; sales: number; total: string }>;
  classes: Record<'A' | 'B' | 'C', { products: number; share: string }>;
  products: Array<{
    variantId: string;
    sku: string;
    name: string;
    revenue: string;
    share: string;
    class: 'A' | 'B' | 'C';
  }>;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MEANING = {
  A: 'Los que sostienen el negocio: nunca deben faltar.',
  B: 'Venden bien: cuida su stock.',
  C: 'Aportan poco: no inviertas de más en ellos.',
} as const;

/** Cuándo se vende más y qué productos pesan más en lo que ganas. */
export function PatternsTab({ branchId }: { branchId?: string }) {
  const { organizationId, money } = useOrganization();
  const [days, setDays] = useState('90');
  const query = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'reports',
      'patterns',
      days,
      branchId,
    ],
    queryFn: ({ signal }) =>
      api.get<Patterns>(`/organizations/${organizationId}/sales-insights`, {
        query: { days, branchId },
        signal,
      }),
  });

  return (
    <div className="space-y-4">
      <div className="w-56">
        <Select
          aria-label="Período del análisis"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        >
          <option value="30">Últimos 30 días</option>
          <option value="90">Últimos 90 días</option>
          <option value="365">Último año</option>
        </Select>
      </div>
      <QueryState query={query}>
        {(data) => {
          // Todas las horas y días aparecen, aunque no hayan vendido.
          const hours = Array.from({ length: 24 }, (_, hour) => {
            const found = data.hours.find((h) => h.hour === hour);
            return {
              key: String(hour),
              label: String(hour),
              title: `${hour}:00 – ${hour}:59 · ${found?.sales ?? 0} ventas`,
              value: Number(found?.total ?? 0),
            };
          });
          const weekdays = WEEKDAYS.map((label, index) => {
            const found = data.weekdays.find((d) => d.day === index + 1);
            return {
              key: label,
              label,
              title: `${label} · ${found?.sales ?? 0} ventas`,
              value: Number(found?.total ?? 0),
            };
          });
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard
                  title="Ventas por hora"
                  description="Total vendido en cada hora del día."
                >
                  <ColumnChart
                    ariaLabel="Ventas por hora del día"
                    height={180}
                    points={hours}
                    format={(v) => money(String(v))}
                  />
                </ChartCard>
                <ChartCard
                  title="Ventas por día de la semana"
                  description="Total vendido en cada día."
                >
                  <ColumnChart
                    ariaLabel="Ventas por día de la semana"
                    height={180}
                    points={weekdays}
                    format={(v) => money(String(v))}
                  />
                </ChartCard>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {(['A', 'B', 'C'] as const).map((cls) => (
                  <Card key={cls}>
                    <p className="text-sm text-muted-foreground">Clase {cls}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {data.classes[cls].products} productos ·{' '}
                      {Number(data.classes[cls].share).toFixed(0)} %
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {MEANING[cls]}
                    </p>
                  </Card>
                ))}
              </div>
              {data.products.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Sin ventas en el período.
                </p>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Artículo</TH>
                      <TH>Clase</TH>
                      <TH numeric>Ingreso</TH>
                      <TH numeric>% del total</TH>
                    </TR>
                  </THead>
                  <tbody>
                    {data.products.map((p) => (
                      <TR key={p.variantId}>
                        <TD>{p.name}</TD>
                        <TD>
                          <Badge
                            tone={
                              p.class === 'A'
                                ? 'success'
                                : p.class === 'B'
                                  ? 'info'
                                  : 'neutral'
                            }
                          >
                            {p.class}
                          </Badge>
                        </TD>
                        <TD numeric>{money(p.revenue)}</TD>
                        <TD numeric>{Number(p.share).toFixed(1)} %</TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              )}
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
