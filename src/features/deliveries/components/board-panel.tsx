'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Select } from '@/components/ui/forms/select';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  assignDelivery,
  boardKey,
  couriersKey,
  deliveriesPrefix,
  dispatchDelivery,
  fetchBoard,
  fetchCouriers,
} from '../api';
import type { Courier, Delivery, DeliveryStage } from '../types';
import { FailDialog } from './fail-dialog';
import { TimelineDialog } from './timeline-dialog';

const COLUMNS: Array<{ stage: DeliveryStage; title: string; hint: string }> = [
  { stage: 'PENDING', title: 'Por asignar', hint: 'Sin repartidor todavía' },
  { stage: 'ASSIGNED', title: 'Asignados', hint: 'Listos para salir' },
  { stage: 'ON_THE_WAY', title: 'En camino', hint: 'Ya salieron' },
];

export function BoardPanel() {
  const { organizationId } = useOrganization();
  const [courierId, setCourierId] = useState('');
  const [failing, setFailing] = useState<Delivery | null>(null);
  const [history, setHistory] = useState<Delivery | null>(null);
  const params = { courierId: courierId || undefined };
  const board = useQuery({
    queryKey: boardKey(organizationId, params),
    queryFn: ({ signal }) => fetchBoard(organizationId, params, signal),
    // Los pedidos cambian de etapa mientras se reparte.
    refetchInterval: 30_000,
  });
  const couriers = useQuery({
    queryKey: couriersKey(organizationId, { limit: 100 }),
    queryFn: ({ signal }) =>
      fetchCouriers(organizationId, { limit: 100 }, signal),
  });
  const active: Courier[] = couriers.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Filtrar por repartidor"
          value={courierId}
          onChange={(e) => setCourierId(e.target.value)}
          className="max-w-56"
        >
          <option value="">Todos los repartidores</option>
          {active.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <p className="text-xs text-muted-foreground">
          Los pedidos a domicilio se crean en el punto de venta (Separados).
          Para entregar y cobrar, ábrelo allí con “Entregar”.
        </p>
      </div>
      <QueryState
        query={board}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="No hay pedidos a domicilio abiertos"
            description="Cuando registres uno con dirección de entrega, aparecerá aquí."
          />
        }
      >
        {({ items }) => (
          <div className="grid gap-4 lg:grid-cols-3">
            {COLUMNS.map((column) => {
              const rows = items.filter((d) => d.stage === column.stage);
              return (
                <section
                  key={column.stage}
                  aria-label={column.title}
                  className="space-y-3"
                >
                  <header>
                    <h3 className="text-sm font-semibold">
                      {column.title}{' '}
                      <span className="text-muted-foreground">
                        ({rows.length})
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {column.hint}
                    </p>
                  </header>
                  {rows.map((d) => (
                    <DeliveryCard
                      key={d.id}
                      delivery={d}
                      couriers={active}
                      onFail={() => setFailing(d)}
                      onHistory={() => setHistory(d)}
                    />
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </QueryState>
      <FailDialog delivery={failing} onClose={() => setFailing(null)} />
      <TimelineDialog delivery={history} onClose={() => setHistory(null)} />
    </div>
  );
}

function DeliveryCard({
  delivery: d,
  couriers,
  onFail,
  onHistory,
}: {
  delivery: Delivery;
  couriers: Courier[];
  onFail: () => void;
  onHistory: () => void;
}) {
  const { organizationId, money, dateTime } = useOrganization();
  const [choice, setChoice] = useState('');
  const refresh = [deliveriesPrefix(organizationId)];
  const assign = useApiMutation({
    mutationFn: (courier: string) =>
      assignDelivery(organizationId, d.id, courier),
    invalidate: refresh,
    successMessage: 'Repartidor asignado',
    onSuccess: () => setChoice(''),
  });
  const dispatch = useApiMutation({
    mutationFn: () => dispatchDelivery(organizationId, d.id),
    invalidate: refresh,
    successMessage: 'Pedido en camino',
  });
  const selected = choice || d.courierId || '';

  return (
    <article className="space-y-2 rounded-md border border-border p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">{d.customerName}</p>
          {d.customerPhone ? (
            <p className="text-xs text-muted-foreground">{d.customerPhone}</p>
          ) : null}
        </div>
        {d.attempts > 0 ? (
          <Badge tone="warning">
            {d.attempts === 1
              ? '1 intento fallido'
              : `${d.attempts} intentos fallidos`}
          </Badge>
        ) : null}
      </div>
      <p>{d.address}</p>
      <p className="text-xs text-muted-foreground">
        {d.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}
        {d.note ? ` — ${d.note}` : ''}
      </p>
      <p className="text-xs">
        Total {money(d.total)} ·{' '}
        <strong>
          {/[1-9]/.test(d.toCollect)
            ? `cobrar ${money(d.toCollect)}`
            : 'ya pagado'}
        </strong>
      </p>
      {d.onTheWayAt ? (
        <p className="text-xs text-muted-foreground">
          Salió {dateTime(d.onTheWayAt)}
          {d.courierName ? ` con ${d.courierName}` : ''}
        </p>
      ) : null}

      {d.stage !== 'ON_THE_WAY' ? (
        <div className="flex items-center gap-1">
          <Select
            aria-label={`Repartidor de ${d.customerName}`}
            value={selected}
            onChange={(e) => setChoice(e.target.value)}
          >
            <option value="">Elige repartidor…</option>
            {couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={assign.isPending || !selected || selected === d.courierId}
            onClick={() => assign.mutate(selected)}
          >
            Asignar
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1">
        {d.stage === 'ASSIGNED' ? (
          <Button
            size="sm"
            disabled={dispatch.isPending}
            onClick={() => dispatch.mutate()}
          >
            En camino
          </Button>
        ) : null}
        {d.stage === 'ON_THE_WAY' ? (
          <Button variant="outline" size="sm" onClick={onFail}>
            No se pudo entregar
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onHistory}>
          Historial
        </Button>
      </div>
    </article>
  );
}
