'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { DatePicker } from '@/components/ui/forms/date-picker';
import { FormField } from '@/components/ui/forms/form-field';
import { Select } from '@/components/ui/forms/select';
import { Textarea } from '@/components/ui/forms/textarea';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useCustomers } from '@/lib/queries/reference';
import { todayIn } from '@/lib/dates';
import {
  appointmentsPrefix,
  bookAppointment,
  fetchProfessionals,
  fetchServices,
  professionalsKey,
  rescheduleAppointment,
  servicesKey,
} from '../api';
import type { Appointment } from '../types';
import { SlotPicker } from './slot-picker';

/** Nueva cita: cliente, servicio, profesional, día y un horario libre. */
export function BookingDialog({
  open,
  initialDay,
  onClose,
}: {
  open: boolean;
  initialDay: string;
  onClose: () => void;
}) {
  // Se vuelve a montar cada vez que se abre, para empezar con el formulario limpio.
  return open ? (
    <BookingForm initialDay={initialDay} onClose={onClose} />
  ) : null;
}

function BookingForm({
  initialDay,
  onClose,
}: {
  initialDay: string;
  onClose: () => void;
}) {
  const { organizationId, timeZone } = useOrganization();
  const customers = useCustomers(organizationId);
  const services = useQuery({
    queryKey: servicesKey(organizationId, { limit: 100 }),
    queryFn: ({ signal }) =>
      fetchServices(organizationId, { limit: 100 }, signal),
  });
  const professionals = useQuery({
    queryKey: professionalsKey(organizationId, { limit: 100 }),
    queryFn: ({ signal }) =>
      fetchProfessionals(organizationId, { limit: 100 }, signal),
  });
  const [customerId, setCustomerId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [professionalId, setProfessionalId] = useState('');
  const [day, setDay] = useState(initialDay);
  const [startsAt, setStartsAt] = useState('');
  const [note, setNote] = useState('');

  const mutation = useApiMutation({
    mutationFn: () =>
      bookAppointment(organizationId, {
        customerId,
        serviceId,
        professionalId,
        startsAt,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Cita agendada',
    onSuccess: onClose,
  });
  const ready = Boolean(customerId && serviceId && professionalId && startsAt);

  return (
    <FormDialog
      open
      onClose={onClose}
      title="Nueva cita"
      submitLabel="Agendar"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) mutation.mutate();
      }}
    >
      <FormField id="b-customer" label="Cliente">
        <Select
          id="b-customer"
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
        >
          <option value="">Elige el cliente…</option>
          {(customers.data ?? [])
            .filter((c) => !c.archivedAt)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
      </FormField>
      <FormField id="b-service" label="Servicio">
        <Select
          id="b-service"
          value={serviceId}
          onChange={(e) => {
            setServiceId(e.target.value);
            setStartsAt('');
          }}
        >
          <option value="">Elige el servicio…</option>
          {(services.data?.items ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.durationMin} min
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="b-pro" label="Profesional">
        <Select
          id="b-pro"
          value={professionalId}
          onChange={(e) => {
            setProfessionalId(e.target.value);
            setStartsAt('');
          }}
        >
          <option value="">Elige quién atiende…</option>
          {(professionals.data?.items ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="b-day" label="Día">
        <DatePicker
          id="b-day"
          aria-label="Día de la cita"
          value={day}
          today={todayIn(timeZone)}
          min={todayIn(timeZone)}
          onChange={(value) => {
            setDay(value);
            setStartsAt('');
          }}
        />
      </FormField>
      <div>
        <p className="mb-1 text-sm font-medium">Horario</p>
        <SlotPicker
          params={
            serviceId && professionalId && day
              ? { serviceId, professionalId, day }
              : null
          }
          value={startsAt}
          onChange={setStartsAt}
        />
      </div>
      <FormField id="b-note" label="Nota (opcional)">
        <Textarea
          id="b-note"
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

/** Cambia una cita de día u hora, con el mismo profesional y servicio. */
export function RescheduleDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  return appointment ? (
    <RescheduleForm
      key={appointment.id}
      appointment={appointment}
      onClose={onClose}
    />
  ) : null;
}

function RescheduleForm({
  appointment: a,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const { organizationId, timeZone } = useOrganization();
  const [day, setDay] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(a.startsAt)),
  );
  const [startsAt, setStartsAt] = useState('');
  const mutation = useApiMutation({
    mutationFn: () => rescheduleAppointment(organizationId, a.id, startsAt),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Cita reprogramada',
    onSuccess: onClose,
  });
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Reprogramar cita"
      description={`${a.customerName} · ${a.serviceName} con ${a.professionalName}`}
      submitLabel="Reprogramar"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (startsAt) mutation.mutate();
      }}
    >
      <FormField id="r-day" label="Nuevo día">
        <DatePicker
          id="r-day"
          aria-label="Nuevo día"
          value={day}
          today={todayIn(timeZone)}
          min={todayIn(timeZone)}
          onChange={(value) => {
            setDay(value);
            setStartsAt('');
          }}
        />
      </FormField>
      <div>
        <p className="mb-1 text-sm font-medium">Horario</p>
        <SlotPicker
          params={{
            professionalId: a.professionalId,
            serviceId: a.serviceId,
            day,
            exceptId: a.id,
          }}
          value={startsAt}
          onChange={setStartsAt}
        />
      </div>
    </FormDialog>
  );
}
