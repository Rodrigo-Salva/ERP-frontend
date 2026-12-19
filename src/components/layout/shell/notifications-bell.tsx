'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';

interface Notice {
  kind:
    | 'LOW_STOCK'
    | 'EXPIRED'
    | 'EXPIRING'
    | 'OVERDUE_DEBT'
    | 'OPEN_CASH'
    | 'BELOW_COST'
    | 'COST_RISE';
  severity: 'info' | 'warning' | 'danger';
  count: number;
  path: string;
}

const TEXT: Record<Notice['kind'], (n: number) => string> = {
  LOW_STOCK: (n) =>
    `${n} ${n === 1 ? 'artículo con' : 'artículos con'} stock bajo`,
  EXPIRED: (n) => `${n} ${n === 1 ? 'lote vencido' : 'lotes vencidos'}`,
  EXPIRING: (n) =>
    `${n} ${n === 1 ? 'lote vence' : 'lotes vencen'} en los próximos 7 días`,
  OVERDUE_DEBT: (n) =>
    `${n} ${n === 1 ? 'cliente debe' : 'clientes deben'} desde hace más de 30 días`,
  BELOW_COST: (n) =>
    `${n} ${n === 1 ? 'producto se vende' : 'productos se venden'} por debajo de su costo`,
  COST_RISE: (n) =>
    `${n} ${n === 1 ? 'producto subió' : 'productos subieron'} más de 10 % de costo en el último mes`,
  OPEN_CASH: (n) =>
    `${n} ${n === 1 ? 'caja quedó abierta' : 'cajas quedaron abiertas'} de días anteriores`,
};

/** Campana con lo que hoy necesita atención; se actualiza sola cada pocos minutos. */
export function NotificationsBell({
  organizationId,
}: {
  organizationId: string;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ['organizations', organizationId, 'notifications'],
    queryFn: ({ signal }) =>
      api.get<{ items: Notice[] }>(
        `/organizations/${organizationId}/notifications`,
        { signal },
      ),
    refetchInterval: 180_000,
    retry: false,
  });
  const items = query.data?.items ?? [];
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="relative"
        aria-label={
          items.length
            ? `Avisos: ${items.length} pendientes`
            : 'Avisos: nada pendiente'
        }
        onClick={() => setOpen(true)}
      >
        <Bell aria-hidden className="size-5" />
        {items.length ? (
          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-destructive text-[11px] font-semibold text-white">
            {items.length}
          </span>
        ) : null}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Avisos">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todo en orden: no hay nada pendiente.
          </p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {items.map((n) => (
              <li key={n.kind}>
                <Link
                  href={`/${organizationId}/${n.path}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-3 py-3 hover:underline"
                >
                  <span
                    className={
                      n.severity === 'danger'
                        ? 'font-medium text-destructive'
                        : ''
                    }
                  >
                    {TEXT[n.kind](n.count)}
                  </span>
                  <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}
