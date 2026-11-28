'use client';

import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { estimateSubtotal } from '../cart';
import type { HeldSale } from '../held';

export function HeldSales({
  sales,
  busy,
  onResume,
  onDiscard,
}: {
  sales: HeldSale[];
  busy: boolean;
  onResume: (sale: HeldSale) => void;
  onDiscard: (id: string) => void;
}) {
  const { money, dateTime } = useOrganization();
  if (sales.length === 0) return null;

  return (
    <section aria-label="Ventas en espera" className="mt-5 space-y-2">
      <h3 className="text-sm font-semibold">En espera ({sales.length})</h3>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {sales.map((sale) => (
          <li key={sale.id} className="flex flex-wrap items-center gap-2 p-3">
            <div className="mr-auto min-w-0">
              <p className="truncate text-sm font-medium">
                {sale.customerName ?? sale.lines[0]?.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {dateTime(sale.heldAt)} · {sale.lines.length}{' '}
                {sale.lines.length === 1 ? 'artículo' : 'artículos'} · aprox.{' '}
                {money(estimateSubtotal(sale.lines))}
              </p>
            </div>
            <Button size="sm" disabled={busy} onClick={() => onResume(sale)}>
              Retomar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onDiscard(sale.id)}
            >
              Descartar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
