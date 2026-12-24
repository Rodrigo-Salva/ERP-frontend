'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { QueryState } from '@/components/ui/data/query-state';
import { Dialog } from '@/components/ui/overlays/dialog';
import { fetchTimeline, timelineKey } from '../api';
import type { Delivery, DeliveryEventKind } from '../types';

const LABEL: Record<DeliveryEventKind, string> = {
  ASSIGNED: 'Asignado',
  ON_THE_WAY: 'Salió en camino',
  FAILED: 'No se pudo entregar',
  DELIVERED: 'Entregado',
  CANCELLED: 'Pedido cancelado',
};

export function TimelineDialog({
  delivery,
  onClose,
}: {
  delivery: Delivery | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={delivery !== null}
      onClose={onClose}
      title="Historial del pedido"
      description={
        delivery
          ? `${delivery.customerName} · ${delivery.address ?? ''}`
          : undefined
      }
    >
      {delivery ? <Body id={delivery.id} /> : null}
    </Dialog>
  );
}

function Body({ id }: { id: string }) {
  const { organizationId, dateTime } = useOrganization();
  const query = useQuery({
    queryKey: timelineKey(organizationId, id),
    queryFn: ({ signal }) => fetchTimeline(organizationId, id, signal),
  });
  return (
    <QueryState query={query}>
      {({ items }) =>
        items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún sin movimientos.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((e) => (
              <li key={e.id} className="text-sm">
                <p className="font-medium">
                  {LABEL[e.kind]}
                  {e.courierName ? ` · ${e.courierName}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dateTime(e.createdAt)} · por {e.actorName}
                </p>
                {e.note ? <p className="text-xs">“{e.note}”</p> : null}
              </li>
            ))}
          </ol>
        )
      }
    </QueryState>
  );
}
