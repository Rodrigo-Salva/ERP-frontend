'use client';

import { Tabs } from '@/components/ui/data/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { AttendancePanel } from './attendance-panel';
import { EmployeesPanel } from './employees-panel';
import { SheetPanel } from './sheet-panel';

export function PayrollView() {
  return (
    <>
      <PageHeader
        title="Personal y sueldos"
        description="Lleva la asistencia de tu equipo y calcula el sueldo del mes con faltas, bonos y adelantos."
      />
      <Tabs
        tabs={[
          {
            key: 'attendance',
            label: 'Asistencia',
            content: <AttendancePanel />,
          },
          { key: 'sheet', label: 'Sueldos', content: <SheetPanel /> },
          { key: 'employees', label: 'Personal', content: <EmployeesPanel /> },
        ]}
      />
    </>
  );
}
