'use client';

import { Tabs } from '@/components/ui/data/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { BoardPanel } from './board-panel';
import { CouriersPanel } from './couriers-panel';

export function DeliveriesView() {
  return (
    <>
      <PageHeader
        title="Reparto"
        description="Asigna los pedidos a domicilio a un repartidor y sigue cada entrega hasta que llega."
      />
      <Tabs
        tabs={[
          { key: 'board', label: 'Pedidos', content: <BoardPanel /> },
          {
            key: 'couriers',
            label: 'Repartidores',
            content: <CouriersPanel />,
          },
        ]}
      />
    </>
  );
}
