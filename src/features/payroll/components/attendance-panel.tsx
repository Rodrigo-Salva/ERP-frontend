'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge, type BadgeTone } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { DatePicker } from '@/components/ui/forms/date-picker';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { addDays, todayIn } from '@/lib/dates';
import {
  attendanceKey,
  checkIn,
  checkOut,
  fetchAttendance,
  markAttendance,
  payrollPrefix,
} from '../api';
import type { AttendanceRow, AttendanceStatus } from '../types';

const STATUS: Record<AttendanceStatus, { label: string; tone: BadgeTone }> = {
  PRESENT: { label: 'Presente', tone: 'success' },
  ABSENT: { label: 'Faltó', tone: 'danger' },
  JUSTIFIED: { label: 'Falta justificada', tone: 'warning' },
};

export function AttendancePanel() {
  const { organizationId, timeZone } = useOrganization();
  const today = todayIn(timeZone);
  const [day, setDay] = useState(today);
  const query = useQuery({
    queryKey: attendanceKey(organizationId, day),
    queryFn: ({ signal }) => fetchAttendance(organizationId, day, signal),
  });
  const time = (iso: string) =>
    new Intl.DateTimeFormat('es', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));

  const run = useApiMutation({
    mutationFn: (v: {
      employeeId: string;
      action: 'in' | 'out' | AttendanceStatus;
    }) =>
      v.action === 'in'
        ? checkIn(organizationId, v.employeeId)
        : v.action === 'out'
          ? checkOut(organizationId, v.employeeId)
          : markAttendance(organizationId, {
              employeeId: v.employeeId,
              day,
              status: v.action,
            }),
    invalidate: [payrollPrefix(organizationId)],
    successMessage: 'Asistencia anotada',
  });

  const actions = (row: AttendanceRow) => {
    const status = row.record?.status;
    const buttons: Array<{
      label: string;
      action: 'in' | 'out' | AttendanceStatus;
      primary?: boolean;
    }> = [];
    if (day === today && !row.record)
      buttons.push({ label: 'Marcar entrada', action: 'in', primary: true });
    if (
      day === today &&
      status === 'PRESENT' &&
      row.record?.checkIn &&
      !row.record.checkOut
    )
      buttons.push({ label: 'Marcar salida', action: 'out', primary: true });
    if (status !== 'PRESENT' && !(day === today && !row.record))
      buttons.push({ label: 'Presente', action: 'PRESENT' });
    if (status !== 'ABSENT') buttons.push({ label: 'Faltó', action: 'ABSENT' });
    if (status !== 'JUSTIFIED')
      buttons.push({ label: 'Justificada', action: 'JUSTIFIED' });
    return buttons;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          aria-label="Día anterior"
          onClick={() => setDay(addDays(day, -1))}
        >
          ‹
        </Button>
        <DatePicker
          aria-label="Día de asistencia"
          value={day}
          today={today}
          max={today}
          onChange={(value) => value && setDay(value)}
        />
        <Button
          variant="outline"
          size="sm"
          aria-label="Día siguiente"
          disabled={day >= today}
          onClick={() => setDay(addDays(day, 1))}
        >
          ›
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Aún no hay personal"
            description="Registra a tu equipo en la pestaña «Personal» para llevar su asistencia."
          />
        }
      >
        {({ items }) => (
          <ul className="space-y-2">
            {items.map((row) => (
              <li
                key={row.employeeId}
                className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3 text-sm"
              >
                <div className="min-w-48 flex-1">
                  <p className="font-medium">
                    {row.name}{' '}
                    {row.record ? (
                      <Badge tone={STATUS[row.record.status].tone}>
                        {STATUS[row.record.status].label}
                      </Badge>
                    ) : (
                      <Badge>Sin anotar</Badge>
                    )}{' '}
                    {row.record && row.record.lateMinutes > 0 ? (
                      <Badge tone="warning">
                        Tardó {row.record.lateMinutes} min
                      </Badge>
                    ) : null}{' '}
                    {row.record && row.record.overtimeMinutes > 0 ? (
                      <Badge tone="info">
                        Extra {row.record.overtimeMinutes} min
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.position ?? ''}
                    {row.record?.checkIn
                      ? ` · Entrada ${time(row.record.checkIn)}`
                      : ''}
                    {row.record?.checkOut
                      ? ` · Salida ${time(row.record.checkOut)}`
                      : ''}
                    {row.record?.note ? ` · ${row.record.note}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {actions(row).map((b) => (
                    <Button
                      key={b.action}
                      size="sm"
                      variant={b.primary ? 'primary' : 'outline'}
                      disabled={run.isPending}
                      aria-label={`${b.label} de ${row.name}`}
                      onClick={() =>
                        run.mutate({
                          employeeId: row.employeeId,
                          action: b.action,
                        })
                      }
                    >
                      {b.label}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </div>
  );
}
