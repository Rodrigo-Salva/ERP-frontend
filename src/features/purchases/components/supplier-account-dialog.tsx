'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys, useOpenCashSessions } from '@/lib/queries/cash';
import {
  fetchSupplierAccount,
  paySupplier,
  purchasesPrefix,
  voidSupplierPayment,
} from '../api';
import { dayLabel } from '../due';
import type { Supplier, SupplierAccount } from '../types';

const KINDS = {
  PURCHASE: 'Compra al crédito',
  PAYMENT: 'Pago',
  VOID: 'Pago anulado',
  RETURN: 'Devolución',
};
type Entry = SupplierAccount['entries'][number];

export function SupplierAccountDialog({
  supplier,
  onClose,
}: {
  supplier: Pick<Supplier, 'id' | 'name'> | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={supplier !== null}
      onClose={onClose}
      title={supplier ? `Cuenta con ${supplier.name}` : 'Cuenta'}
    >
      {supplier ? <Body key={supplier.id} supplierId={supplier.id} /> : null}
    </Dialog>
  );
}

function Body({ supplierId }: { supplierId: string }) {
  const { organizationId, money, dateTime, can } = useOrganization();
  const sessions = useOpenCashSessions(organizationId);
  const payKey = useIdempotency();
  const voidKey = useIdempotency();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  // '' = el dinero no sale de ninguna caja.
  const [source, setSource] = useState('');
  const [voiding, setVoiding] = useState<Entry | null>(null);
  const [reason, setReason] = useState('');
  const [chosenSession, setSession] = useState('');
  const returnSession = chosenSession || sessions.data?.[0]?.id || '';
  const query = useQuery({
    queryKey: [...purchasesPrefix(organizationId), 'account', supplierId],
    queryFn: ({ signal }) =>
      fetchSupplierAccount(organizationId, supplierId, signal),
  });
  const invalidate = [
    purchasesPrefix(organizationId),
    cashKeys.all(organizationId),
  ];

  const pay = useApiMutation({
    mutationFn: () => {
      const body = {
        amount: amount.trim(),
        ...(source ? { cashSessionId: source } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      return paySupplier(organizationId, supplierId, body, payKey.keyFor(body));
    },
    invalidate,
    successMessage: 'Pago registrado',
    onSuccess: () => {
      payKey.renew();
      setAmount('');
      setNote('');
    },
  });

  const cancel = useApiMutation({
    mutationFn: (entry: Entry) => {
      const body = {
        reason: reason.trim(),
        ...(entry.fromCash ? { cashSessionId: returnSession } : {}),
      };
      return voidSupplierPayment(
        organizationId,
        supplierId,
        entry.id,
        body,
        voidKey.keyFor({ id: entry.id, ...body }),
      );
    },
    invalidate,
    successMessage: 'Pago anulado',
    onSuccess: () => {
      voidKey.renew();
      setVoiding(null);
      setReason('');
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    pay.mutate(undefined);
  }

  const sessionOptions = sessions.data?.map((s) => (
    <option key={s.id} value={s.id}>
      Caja abierta el {dateTime(s.createdAt)}
    </option>
  ));

  return (
    <QueryState query={query}>
      {(account) => (
        <div className="space-y-4">
          <p className="text-lg font-semibold">
            Le debes {money(account.balance)}
          </p>
          {/[1-9]/.test(account.overdue) ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              Vencido: {money(account.overdue)}
              {account.oldestDueOn
                ? ` (desde el ${dayLabel(account.oldestDueOn)})`
                : ''}
            </p>
          ) : account.nextDueOn ? (
            <p className="text-sm text-muted-foreground">
              Próximo pago: {dayLabel(account.nextDueOn)}
            </p>
          ) : null}
          {/[1-9]/.test(account.balance) ? (
            <form onSubmit={submit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="supplier-amount" label="Importe del pago">
                  <Input
                    id="supplier-amount"
                    inputMode="decimal"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </FormField>
                <FormField id="supplier-source" label="De dónde sale">
                  <Select
                    id="supplier-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    <option value="">Fuera de la caja (banco u otro)</option>
                    {can('cash.adjust') ? sessionOptions : null}
                  </Select>
                </FormField>
              </div>
              <FormField id="supplier-note" label="Nota (opcional)">
                <Input
                  id="supplier-note"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </FormField>
              <Button type="submit" disabled={pay.isPending}>
                Registrar pago
              </Button>
            </form>
          ) : null}
          {voiding ? (
            <form
              className="space-y-3 rounded-md border border-border p-3"
              onSubmit={(event) => {
                event.preventDefault();
                cancel.mutate(voiding);
              }}
            >
              <p className="text-sm font-medium">
                Anular el pago de {money(voiding.amount.replace(/^-/, ''))}.
              </p>
              {voiding.fromCash ? (
                sessions.data?.length ? (
                  <FormField
                    id="supplier-return"
                    label="Caja donde vuelve el efectivo"
                  >
                    <Select
                      id="supplier-return"
                      value={returnSession}
                      onChange={(e) => setSession(e.target.value)}
                    >
                      {sessionOptions}
                    </Select>
                  </FormField>
                ) : (
                  <p role="status" className="text-sm">
                    El pago salió de la caja: abre una para devolver el
                    efectivo.
                  </p>
                )
              ) : null}
              <FormField id="supplier-reason" label="Motivo de la anulación">
                <Input
                  id="supplier-reason"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setVoiding(null)}>
                  Volver
                </Button>
                <Button
                  type="submit"
                  disabled={
                    cancel.isPending || (voiding.fromCash && !returnSession)
                  }
                >
                  Confirmar anulación
                </Button>
              </div>
            </form>
          ) : null}
          {account.entries.length ? (
            <Table>
              <THead>
                <TR>
                  <TH>Fecha</TH>
                  <TH>Movimiento</TH>
                  <TH numeric>Importe</TH>
                  <TH>
                    <span className="sr-only">Acciones</span>
                  </TH>
                </TR>
              </THead>
              <tbody>
                {account.entries.map((entry) => (
                  <TR key={entry.id}>
                    <TD>{dateTime(entry.at)}</TD>
                    <TD>
                      {[
                        KINDS[entry.kind],
                        entry.detail,
                        entry.dueOn
                          ? `pagar hasta el ${dayLabel(entry.dueOn)}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </TD>
                    <TD numeric>{money(entry.amount)}</TD>
                    <TD>
                      {entry.kind !== 'PAYMENT' ? null : entry.voided ? (
                        <span className="text-xs text-muted-foreground">
                          Anulado
                        </span>
                      ) : can('cash.adjust') ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setVoiding(entry)}
                        >
                          Anular
                        </Button>
                      ) : null}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">
              Sin compras al crédito.
            </p>
          )}
        </div>
      )}
    </QueryState>
  );
}
