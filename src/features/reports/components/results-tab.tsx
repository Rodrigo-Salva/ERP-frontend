'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { Select } from '@/components/ui/forms/select';
import { api } from '@/lib/api/client';

interface Results {
  months: Array<{
    month: string;
    revenue: string;
    cost: string;
    grossProfit: string;
    expenses: string;
    shrinkage: string;
    netProfit: string;
  }>;
  staff: Array<{ id: string; name: string; sales: number; total: string }>;
  shifts: Array<{
    id: string;
    name: string;
    sessions: number;
    hours: string;
    difference: string;
    shortages: number;
  }>;
  shrinkageReasons: Array<{ reason: string; units: string; value: string }>;
  goal: { daily: string | null; today: string };
}

/** Estado de resultados por mes, avance de la meta de hoy y ventas por persona. */
export function ResultsTab({ branchId }: { branchId?: string }) {
  const { organizationId, money, locale } = useOrganization();
  const [months, setMonths] = useState('6');
  const query = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'reports',
      'results',
      months,
      branchId,
    ],
    queryFn: ({ signal }) =>
      api.get<Results>(`/organizations/${organizationId}/monthly-results`, {
        query: { months, branchId },
        signal,
      }),
  });
  const monthName = (key: string) =>
    new Intl.DateTimeFormat(locale, {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${key}-01T00:00:00Z`));

  return (
    <div className="space-y-4">
      <div className="w-56">
        <Select
          aria-label="Meses a mostrar"
          value={months}
          onChange={(e) => setMonths(e.target.value)}
        >
          <option value="3">Últimos 3 meses</option>
          <option value="6">Últimos 6 meses</option>
          <option value="12">Últimos 12 meses</option>
        </Select>
      </div>
      <QueryState query={query}>
        {(data) => {
          const goal = data.goal.daily ? Number(data.goal.daily) : null;
          const done = Number(data.goal.today);
          const percent = goal
            ? Math.min(100, Math.round((done / goal) * 100))
            : 0;
          return (
            <>
              {goal ? (
                <Card>
                  <p className="text-sm text-muted-foreground">Meta de hoy</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {money(data.goal.today)} de {money(data.goal.daily!)} (
                    {percent} %)
                  </p>
                  <div
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Avance de la meta diaria"
                    className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </Card>
              ) : null}
              <Table>
                <THead>
                  <TR>
                    <TH>Mes</TH>
                    <TH className="text-right">Ventas netas</TH>
                    <TH className="text-right">Costo</TH>
                    <TH className="text-right">Utilidad bruta</TH>
                    <TH className="text-right">Gastos</TH>
                    <TH className="text-right">Merma</TH>
                    <TH className="text-right">Utilidad neta</TH>
                  </TR>
                </THead>
                <tbody>
                  {data.months.map((m) => (
                    <TR key={m.month}>
                      <TD className="capitalize">{monthName(m.month)}</TD>
                      <TD className="text-right tabular-nums">
                        {money(m.revenue)}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {money(m.cost)}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {money(m.grossProfit)}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {money(m.expenses)}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {money(m.shrinkage)}
                      </TD>
                      <TD
                        className={`text-right font-semibold tabular-nums ${
                          Number(m.netProfit) < 0 ? 'text-destructive' : ''
                        }`}
                      >
                        {money(m.netProfit)}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
              <p className="text-xs text-muted-foreground">
                Ventas sin impuestos, menos devoluciones. La merma son los
                ajustes de inventario que bajan stock.
              </p>
              <Card>
                <h3 className="mb-2 text-sm font-semibold">
                  Turnos de caja (este mes)
                </h3>
                {data.shifts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Sin turnos este mes.
                  </p>
                ) : (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Persona</TH>
                        <TH numeric>Turnos</TH>
                        <TH numeric>Horas</TH>
                        <TH numeric>Diferencia total</TH>
                        <TH numeric>Veces que faltó</TH>
                      </TR>
                    </THead>
                    <tbody>
                      {data.shifts.map((p) => (
                        <TR key={p.id}>
                          <TD>{p.name}</TD>
                          <TD numeric>{p.sessions}</TD>
                          <TD numeric>{p.hours}</TD>
                          <TD
                            numeric
                            className={
                              Number(p.difference) < 0 ? 'text-destructive' : ''
                            }
                          >
                            {money(p.difference)}
                          </TD>
                          <TD numeric>{p.shortages}</TD>
                        </TR>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">
                    Ventas por persona (este mes)
                  </h3>
                  {data.staff.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Sin ventas este mes.
                    </p>
                  ) : (
                    <ol className="divide-y divide-border text-sm">
                      {data.staff.map((p, i) => (
                        <li key={p.id} className="flex justify-between py-1.5">
                          <span>
                            {i + 1}. {p.name}{' '}
                            <span className="text-muted-foreground">
                              ({p.sales})
                            </span>
                          </span>
                          <span className="tabular-nums">{money(p.total)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">
                    Dónde se pierde más
                  </h3>
                  {data.shrinkageReasons.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Sin mermas en el período.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {data.shrinkageReasons.map((r) => (
                        <li
                          key={r.reason}
                          className="flex justify-between py-1.5"
                        >
                          <span>{r.reason}</span>
                          <span className="tabular-nums">{money(r.value)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
