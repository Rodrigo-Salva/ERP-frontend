'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/data/badge';
import { fetchPayables, purchasesPrefix } from '../api';
import { dayLabel, dueText } from '../due';
import type { Supplier } from '../types';

/** Lo que se debe a los proveedores, con lo vencido primero. No aparece si no se debe nada. */
export function PayablesPanel({
  onOpen,
}: {
  onOpen: (supplier: Pick<Supplier, 'id' | 'name'>) => void;
}) {
  const { organizationId, money } = useOrganization();
  const query = useQuery({
    queryKey: [...purchasesPrefix(organizationId), 'payables'],
    queryFn: ({ signal }) => fetchPayables(organizationId, signal),
  });
  const data = query.data;
  if (!data || data.items.length === 0) return null;
  const late = /[1-9]/.test(data.overdue);

  return (
    <section
      aria-label="Cuentas por pagar"
      className="space-y-2 rounded-md border border-border p-3"
    >
      <p className="text-sm font-semibold">
        Por pagar a proveedores: {money(data.total)}
        {late ? (
          <span className="ml-2 text-destructive">
            · Vencido: {money(data.overdue)}
          </span>
        ) : null}
      </p>
      <ul className="divide-y divide-border">
        {data.items.map((s) => {
          const isLate = /[1-9]/.test(s.overdue);
          return (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-2 py-1.5 text-sm"
            >
              <span className="font-medium">{s.name}</span>
              {isLate ? <Badge>Vencido</Badge> : null}
              <span className="text-muted-foreground">
                {isLate && s.oldestDueOn
                  ? `${dueText(s.oldestDueOn, data.today)} (${dayLabel(s.oldestDueOn)})`
                  : s.nextDueOn
                    ? `${dueText(s.nextDueOn, data.today)} (${dayLabel(s.nextDueOn)})`
                    : ''}
              </span>
              <span className="ml-auto font-medium">{money(s.balance)}</span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Pagar a ${s.name}`}
                onClick={() => onOpen({ id: s.id, name: s.name })}
              >
                Pagar
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
