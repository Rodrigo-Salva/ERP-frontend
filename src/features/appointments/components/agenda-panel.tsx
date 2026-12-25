'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge, type BadgeTone } from '@/components/ui/data/badge';
import { ExportLinks } from '@/components/shared/export-links';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { DatePicker } from '@/components/ui/forms/date-picker';
import { FormField } from '@/components/ui/forms/form-field';
import { Select } from '@/components/ui/forms/select';
import { Textarea } from '@/components/ui/forms/textarea';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { addDays, monthLabel, todayIn } from '@/lib/dates';
import {
  agendaKey,
  appointmentsExportUrl,
  appointmentsPrefix,
  cancelAppointment,
  fetchAgenda,
  fetchProfessionals,
  moveAppointment,
  professionalsKey,
  remindAppointments,
  type AppointmentAction,
} from '../api';
import type { Appointment, AppointmentStatus } from '../types';
import { BookingDialog, RescheduleDialog } from './booking-dialog';
import { ChargeDialog } from './charge-dialog';

const STATUS: Record<AppointmentStatus, { label: string; tone: BadgeTone }> = {
  SCHEDULED: { label: 'Por confirmar', tone: 'warning' },
  CONFIRMED: { label: 'Confirmada', tone: 'info' },
  COMPLETED: { label: 'Atendida', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
  NO_SHOW: { label: 'No asistió', tone: 'danger' },
};

export function AgendaPanel() {
  const { organizationId, timeZone, money } = useOrganization();
  const today = todayIn(timeZone);
  const [day, setDay] = useState(today);
  const [professionalId, setProfessionalId] = useState('');
  const [booking, setBooking] = useState(false);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [charging, setCharging] = useState<Appointment | null>(null);

  const params = {
    fromDay: day,
    toDay: day,
    professionalId: professionalId || undefined,
  };
  /** El Excel y el CSV traen todo el mes del día que se está viendo. */
  const month = {
    fromDay: `${day.slice(0, 7)}-01`,
    toDay: addDays(
      `${addDays(`${day.slice(0, 7)}-01`, 31).slice(0, 7)}-01`,
      -1,
    ),
    professionalId: professionalId || undefined,
  };
  const agenda = useQuery({
    queryKey: agendaKey(organizationId, params),
    queryFn: ({ signal }) => fetchAgenda(organizationId, params, signal),
    refetchInterval: 60_000,
  });
  const professionals = useQuery({
    queryKey: professionalsKey(organizationId, { limit: 100 }),
    queryFn: ({ signal }) =>
      fetchProfessionals(organizationId, { limit: 100 }, signal),
  });
  const time = (iso: string) =>
    new Intl.DateTimeFormat('es', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));

  const act = useApiMutation({
    mutationFn: (v: { id: string; action: AppointmentAction }) =>
      moveAppointment(organizationId, v.id, v.action),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Cita actualizada',
  });
  const remind = useApiMutation({
    mutationFn: () => remindAppointments(organizationId, addDays(today, 1)),
    successMessage: (r) =>
      r.sent === 0
        ? 'No había citas por recordar (o ya se avisó a todos)'
        : `Recordatorios enviados: ${r.sent}${r.failed ? ` · fallaron ${r.failed}` : ''}`,
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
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
            aria-label="Día de la agenda"
            value={day}
            today={today}
            onChange={(value) => value && setDay(value)}
          />
          <Button
            variant="outline"
            size="sm"
            aria-label="Día siguiente"
            onClick={() => setDay(addDays(day, 1))}
          >
            ›
          </Button>
        </div>
        <Select
          aria-label="Filtrar por profesional"
          value={professionalId}
          onChange={(e) => setProfessionalId(e.target.value)}
          className="max-w-56"
        >
          <option value="">Todos los profesionales</option>
          {(professionals.data?.items ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <div className="ml-auto flex flex-wrap gap-2">
          <ExportLinks
            label={`Citas de ${monthLabel(day)}`}
            xlsx={appointmentsExportUrl(organizationId, month, 'xlsx')}
            csv={appointmentsExportUrl(organizationId, month, 'csv')}
          />
          <Button
            variant="outline"
            disabled={remind.isPending}
            onClick={() => remind.mutate()}
          >
            Recordar mañana por WhatsApp
          </Button>
          <Button onClick={() => setBooking(true)}>Nueva cita</Button>
        </div>
      </div>

      <QueryState
        query={agenda}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="No hay citas este día"
            description="Agenda una con “Nueva cita”; los horarios ocupados no se ofrecen."
          />
        }
      >
        {({ items }) => (
          <ul className="space-y-2">
            {items.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3 text-sm"
              >
                <div className="w-24 font-semibold tabular-nums">
                  {time(a.startsAt)} – {time(a.endsAt)}
                </div>
                <div className="min-w-48 flex-1">
                  <p className="font-medium">
                    {a.customerName}{' '}
                    <Badge tone={STATUS[a.status].tone}>
                      {STATUS[a.status].label}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {a.serviceName} · {money(a.price)} · con{' '}
                    {a.professionalName}
                    {a.customerPhone ? ` · ${a.customerPhone}` : ''}
                  </p>
                  {a.paidAt && a.paidAmount ? (
                    <p className="text-xs font-medium text-green-700 dark:text-green-400">
                      Cobrado {money(a.paidAmount)} · {a.paymentMethodName}
                      {a.paymentReference ? ` (${a.paymentReference})` : ''}
                      {a.folio ? ` · Recibo ${a.folio}` : ''}
                      {a.refunded ? (
                        <Badge tone="danger" className="ml-2">
                          Devuelta
                        </Badge>
                      ) : null}
                    </p>
                  ) : null}
                  {a.note ? (
                    <p className="text-xs text-muted-foreground">“{a.note}”</p>
                  ) : null}
                  {a.cancelReason ? (
                    <p className="text-xs text-muted-foreground">
                      Motivo: {a.cancelReason}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!a.paidAt &&
                  ['SCHEDULED', 'CONFIRMED', 'COMPLETED'].includes(a.status) ? (
                    <Button
                      size="sm"
                      variant={a.status === 'COMPLETED' ? 'primary' : 'outline'}
                      onClick={() => setCharging(a)}
                    >
                      Cobrar
                    </Button>
                  ) : null}
                  {a.status === 'SCHEDULED' ? (
                    <Button
                      size="sm"
                      disabled={act.isPending}
                      onClick={() =>
                        act.mutate({ id: a.id, action: 'confirm' })
                      }
                    >
                      Confirmar
                    </Button>
                  ) : null}
                  {a.status === 'CONFIRMED' || a.status === 'SCHEDULED' ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={act.isPending}
                        onClick={() =>
                          act.mutate({ id: a.id, action: 'complete' })
                        }
                      >
                        Atendida
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={act.isPending}
                        onClick={() =>
                          act.mutate({ id: a.id, action: 'no-show' })
                        }
                      >
                        No asistió
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setMoving(a)}
                      >
                        Reprogramar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setCancelling(a)}
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>

      <BookingDialog
        open={booking}
        initialDay={day < today ? today : day}
        onClose={() => setBooking(false)}
      />
      <RescheduleDialog appointment={moving} onClose={() => setMoving(null)} />
      <ChargeDialog appointment={charging} onClose={() => setCharging(null)} />
      <CancelDialog
        appointment={cancelling}
        onClose={() => setCancelling(null)}
      />
    </div>
  );
}

function CancelDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  return appointment ? (
    <CancelForm
      key={appointment.id}
      appointment={appointment}
      onClose={onClose}
    />
  ) : null;
}

function CancelForm({
  appointment: a,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [reason, setReason] = useState('');
  const mutation = useApiMutation({
    mutationFn: () =>
      cancelAppointment(organizationId, a.id, reason.trim() || undefined),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Cita cancelada; el horario quedó libre',
    onSuccess: onClose,
  });
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Cancelar cita"
      description={`${a.customerName} · ${a.serviceName}`}
      submitLabel="Cancelar la cita"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <FormField id="cancel-reason" label="Motivo (opcional)">
        <Textarea
          id="cancel-reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}
