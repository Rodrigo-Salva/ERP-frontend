'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Dialog } from '@/components/ui/overlays/dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  catalogOrdersKey,
  decideCatalogOrder,
  fetchCatalogOrders,
  type CatalogOrder,
} from '../api';

const STATUS = {
  PENDING: ['Pendiente', 'warning'],
  ACCEPTED: ['Aceptado', 'success'],
  REJECTED: ['Rechazado', 'neutral'],
} as const;

/** Bandeja de pedidos que llegan desde el catálogo público. */
export function CatalogOrdersDialog({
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
      title="Pedidos del catálogo"
      description="Pedidos que los clientes hicieron desde tu catálogo público. Al decidir, el cliente recibe un aviso por WhatsApp si está activo."
      className="w-[min(94vw,46rem)]"
    >
      {open ? <Body /> : null}
    </Dialog>
  );
}

function Body() {
  const { organizationId, money, dateTime } = useOrganization();
  const query = useQuery({
    queryKey: catalogOrdersKey(organizationId),
    queryFn: ({ signal }) => fetchCatalogOrders(organizationId, signal),
    refetchInterval: 30_000,
  });
  const decide = useApiMutation({
    mutationFn: (v: { id: string; action: 'accept' | 'reject' }) =>
      decideCatalogOrder(organizationId, v.id, v.action),
    invalidate: [catalogOrdersKey(organizationId)],
    successMessage: 'Pedido actualizado',
  });
  const card = (o: CatalogOrder) => {
    const [label, tone] = STATUS[o.status];
    return (
      <li
        key={o.id}
        className="space-y-2 rounded-lg border border-border p-3 text-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-medium">{o.customerName}</p>
            <p className="text-xs text-muted-foreground">
              {o.phone} · {dateTime(o.createdAt)}
            </p>
          </div>
          <Badge tone={tone}>{label}</Badge>
        </div>
        <ul className="text-muted-foreground">
          {o.lines.map((l, i) => (
            <li key={i}>
              {l.quantity} × {l.name} — {money(l.price)}
            </li>
          ))}
        </ul>
        {o.note ? <p>Nota: {o.note}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>Total {money(o.total)}</strong>
          {o.status === 'PENDING' ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ id: o.id, action: 'reject' })}
              >
                Rechazar
              </Button>
              <Button
                disabled={decide.isPending}
                onClick={() => decide.mutate({ id: o.id, action: 'accept' })}
              >
                Aceptar
              </Button>
            </div>
          ) : null}
        </div>
      </li>
    );
  };
  return (
    <QueryState query={query}>
      {({ items }) =>
        items.length === 0 ? (
          <EmptyBlock
            title="Sin pedidos"
            description="Cuando alguien pida desde tu catálogo público, aparecerá aquí."
          />
        ) : (
          <ul className="max-h-[60vh] space-y-3 overflow-y-auto">
            {items.map(card)}
          </ul>
        )
      }
    </QueryState>
  );
}
