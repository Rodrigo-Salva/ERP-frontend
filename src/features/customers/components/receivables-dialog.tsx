'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';

interface Row {
  customerId: string;
  name: string;
  phone: string | null;
  balance: string;
  current: string;
  d31: string;
  d61: string;
  d90: string;
  oldestDays: number;
}
interface Receivables {
  totals: Omit<Row, 'customerId' | 'name' | 'phone' | 'oldestDays'>;
  items: Row[];
}

const BUCKETS = [
  ['current', '0–30 días'],
  ['d31', '31–60'],
  ['d61', '61–90'],
  ['d90', 'Más de 90'],
] as const;

/** Quién debe, cuánto y desde cuándo: lo más viejo primero. */
export function ReceivablesDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cuentas por cobrar"
      className="w-[min(96vw,48rem)]"
    >
      {open ? <Body /> : null}
    </Dialog>
  );
}

function Body() {
  const { organizationId, money } = useOrganization();
  const query = useQuery({
    queryKey: ['organizations', organizationId, 'customers', 'receivables'],
    queryFn: ({ signal }) =>
      api.get<Receivables>(
        `/organizations/${organizationId}/customers/receivables`,
        { signal },
      ),
  });
  return (
    <QueryState query={query}>
      {(data) =>
        data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nadie te debe nada. 🎉
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-5">
              <Card className="sm:col-span-1">
                <p className="text-xs text-muted-foreground">Total</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {money(data.totals.balance)}
                </p>
              </Card>
              {BUCKETS.map(([key, label]) => (
                <Card key={key}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-semibold tabular-nums">
                    {money(data.totals[key])}
                  </p>
                </Card>
              ))}
            </div>
            <ul className="divide-y divide-border text-sm">
              {data.items.map((row) => (
                <li
                  key={row.customerId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    <span className="font-medium">{row.name}</span>
                    {row.phone ? (
                      <span className="text-muted-foreground">
                        {' '}
                        · {row.phone}
                      </span>
                    ) : null}
                    <span
                      className={
                        row.oldestDays > 60
                          ? 'block text-xs text-destructive'
                          : 'block text-xs text-muted-foreground'
                      }
                    >
                      Deuda más vieja: {row.oldestDays}{' '}
                      {row.oldestDays === 1 ? 'día' : 'días'}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    {money(row.balance)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      }
    </QueryState>
  );
}
