'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys, useOpenCashSessions } from '@/lib/queries/cash';
import { usePaymentMethods } from '@/lib/queries/reference';
import { money as moneySchema } from '@/lib/schemas/common';
import { appointmentsPrefix, chargeAppointment } from '../api';
import type { Appointment } from '../types';

/** Cobra una cita: el efectivo entra a la caja abierta; Yape, tarjeta, etc. solo quedan anotados. */
export function ChargeDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  return appointment ? (
    <ChargeForm
      key={appointment.id}
      appointment={appointment}
      onClose={onClose}
    />
  ) : null;
}

function ChargeForm({
  appointment: a,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const { organizationId, money, dateTime } = useOrganization();
  const methods = usePaymentMethods(organizationId);
  const sessions = useOpenCashSessions(organizationId);
  const idem = useIdempotency();
  const [methodChoice, setMethodChoice] = useState('');
  const [amount, setAmount] = useState(() => String(Number(a.price)));
  const [reference, setReference] = useState('');
  const [sessionChoice, setSessionChoice] = useState('');

  const list = methods.data ?? [];
  const method = list.find((m) => m.id === methodChoice) ?? list[0];
  const branchSessions = (sessions.data ?? []).filter(
    (s) => s.branchId === a.branchId,
  );
  const sessionId = sessionChoice || branchSessions[0]?.id || '';
  const needsCash = method?.isCash === true;
  const amountOk =
    moneySchema.safeParse(amount).success && /[1-9]/.test(amount);
  const referenceOk =
    !method?.requiresReference || reference.trim().length >= 3;
  const noCash = needsCash && !sessionId;
  const ready = Boolean(method) && amountOk && referenceOk && !noCash;

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        methodId: method!.id,
        amount: amount.trim(),
        ...(method!.requiresReference ? { reference: reference.trim() } : {}),
        ...(needsCash ? { cashSessionId: sessionId } : {}),
      };
      return chargeAppointment(organizationId, a.id, body, idem.keyFor(body));
    },
    invalidate: [
      appointmentsPrefix(organizationId),
      cashKeys.all(organizationId),
    ],
    successMessage: 'Cita cobrada y marcada como atendida',
    onSuccess: () => {
      idem.renew();
      onClose();
    },
  });

  return (
    <FormDialog
      open
      onClose={onClose}
      title="Cobrar cita"
      description={`${a.customerName} · ${a.serviceName} · ${money(a.price)}`}
      submitLabel="Cobrar"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) mutation.mutate();
      }}
    >
      <FormField id="charge-method" label="Medio de pago">
        <Select
          id="charge-method"
          value={method?.id ?? ''}
          onChange={(e) => setMethodChoice(e.target.value)}
        >
          {list.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        id="charge-amount"
        label="Monto"
        error={
          amount !== '' && !amountOk ? 'Ingresa un monto válido' : undefined
        }
      >
        <Input
          id="charge-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </FormField>
      {method?.requiresReference ? (
        <FormField id="charge-ref" label="Número de operación">
          <Input
            id="charge-ref"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </FormField>
      ) : null}
      {needsCash ? (
        noCash ? (
          <p role="status" className="text-sm text-danger">
            Para cobrar en efectivo, abre primero una caja en esta sucursal.
          </p>
        ) : branchSessions.length > 1 ? (
          <FormField id="charge-session" label="Caja que recibe">
            <Select
              id="charge-session"
              value={sessionId}
              onChange={(e) => setSessionChoice(e.target.value)}
            >
              {branchSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Abierta el {dateTime(s.createdAt)}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null
      ) : null}
    </FormDialog>
  );
}
