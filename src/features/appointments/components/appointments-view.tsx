'use client';

import { Tabs } from '@/components/ui/data/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { AgendaPanel } from './agenda-panel';
import { ProfessionalsPanel } from './professionals-panel';
import { ServicesPanel } from './services-panel';

export function AppointmentsView() {
  return (
    <>
      <PageHeader
        title="Citas"
        description="Agenda las reservas de tus clientes por profesional, sin cruces de horario."
      />
      <Tabs
        tabs={[
          { key: 'agenda', label: 'Agenda', content: <AgendaPanel /> },
          { key: 'services', label: 'Servicios', content: <ServicesPanel /> },
          {
            key: 'professionals',
            label: 'Profesionales',
            content: <ProfessionalsPanel />,
          },
        ]}
      />
    </>
  );
}
