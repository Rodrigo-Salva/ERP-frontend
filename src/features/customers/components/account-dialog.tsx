'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Printable } from '@/components/shared/printable';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import type { Customer } from '@/lib/api/types';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys, useOpenCashSessions } from '@/lib/queries/cash';
import { usePaymentMethods } from '@/lib/queries/reference';
import {
  customersPrefix,
  fetchAccount,
  payAccount,
  voidPayment,
  type Account,
} from '../api';
import { PaymentPlanSection } from './payment-plan-section';
import { PaymentReceipt } from './payment-receipt';

const KINDS = {
  SALE: 'Fiado',
  RETURN: 'Devolución',
  PAYMENT: 'Abono',
  VOID: 'Abono anulado',
};
type Entry = Account['entries'][number];

export function AccountDialog({
  customer,
  onClose,
}: {
  customer: Customer | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={customer !== null}
      onClose={onClose}
      title={customer ? `Cuenta de ${customer.name}` : 'Cuenta'}
    >
      {customer ? <Body key={customer.id} customer={customer} /> : null}
    </Dialog>
  );
}

function Body({ customer }: { customer: Customer }) {
  const customerId = customer.id;
  const { organizationId, money, dateTime, can } = useOrganization();
  const [printing, setPrinting] = useState<Entry | null>(null);
  const [voiding, setVoiding] = useState<Entry | null>(null);
  const [reason, setReason] = useState('');
  const voidKey = useIdempotency();
  const methods = usePaymentMethods(organizationId);
  const sessions = useOpenCashSessions(organizationId);
  const idem = useIdempotency();
  const [amount, setAmount] = useState('');
  const [chosenMethod, setMethod] = useState('');
  const [chosenSession, setSession] = useState('');
  const active = methods.data?.filter((m) => !m.archivedAt) ?? [];
  const methodId =
    chosenMethod || (active.find((m) => m.isCash) ?? active[0])?.id || '';
  const cashSessionId = chosenSession || sessions.data?.[0]?.id || '';
  const key = [...customersPrefix(organizationId), 'account', customerId];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchAccount(organizationId, customerId, signal),
  });

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = { amount: amount.trim(), methodId, cashSessionId };
      return payAccount(organizationId, customerId, body, idem.keyFor(body));
    },
    invalidate: [customersPrefix(organizationId), cashKeys.all(organizationId)],
    successMessage: 'Abono registrado',
    onSuccess: () => {
      idem.renew();
      setAmount('');
    },
  });

  const cancel = useApiMutation({
    mutationFn: (entry: Entry) => {
      const body = { cashSessionId, reason: reason.trim() };
      return voidPayment(
        organizationId,
        customerId,
        entry.id,
        body,
        voidKey.keyFor({ id: entry.id, ...body }),
      );
    },
    invalidate: [customersPrefix(organizationId), cashKeys.all(organizationId)],
    successMessage: 'Abono anulado',
    onSuccess: () => {
      voidKey.renew();
      setVoiding(null);
      setReason('');
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate(undefined);
  }

  return (
    <QueryState query={query}>
      {(account) =>
        printing ? (
          <Printable
            copy={
              <PaymentReceipt
                customerName={customer.name}
                entry={printing}
                balance={account.balance}
              />
            }
            actions={<Button onClick={() => setPrinting(null)}>Volver</Button>}
          >
            <PaymentReceipt
              customerName={customer.name}
              entry={printing}
              balance={account.balance}
            />
          </Printable>
        ) : (
          <div className="space-y-4">
            <p className="text-lg font-semibold">
              Debe {money(account.balance)}
              {account.creditLimit ? (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  límite {money(account.creditLimit)}
                </span>
              ) : null}
            </p>
            <PaymentPlanSection
              customerId={customerId}
              balance={account.balance}
            />
            {/[1-9]/.test(account.balance) ? (
              sessions.data?.length ? (
                <form onSubmit={submit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField id="pay-amount" label="Importe del abono">
                      <Input
                        id="pay-amount"
                        inputMode="decimal"
                        required
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </FormField>
                    <FormField id="pay-method" label="Método">
                      <Select
                        id="pay-method"
                        value={methodId}
                        onChange={(e) => setMethod(e.target.value)}
                      >
                        {active.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  {sessions.data.length > 1 ? (
                    <FormField id="pay-session" label="Caja que cobra">
                      <Select
                        id="pay-session"
                        value={cashSessionId}
                        onChange={(e) => setSession(e.target.value)}
                      >
                        {sessions.data.map((s) => (
                          <option key={s.id} value={s.id}>
                            Abierta el {dateTime(s.createdAt)}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  ) : null}
                  <Button type="submit" disabled={mutation.isPending}>
                    Registrar abono
                  </Button>
                </form>
              ) : (
                <p role="status" className="text-sm">
                  Para cobrar un abono, abre primero una caja.
                </p>
              )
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
                  Anular el abono de {money(voiding.amount.replace(/^-/, ''))}.
                  Si fue en efectivo, sale de la caja.
                </p>
                <FormField id="void-reason" label="Motivo de la anulación">
                  <Input
                    id="void-reason"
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
                  <Button type="submit" disabled={cancel.isPending}>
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
                    <TR key={`${entry.kind}-${entry.id}`}>
                      <TD>{dateTime(entry.at)}</TD>
                      <TD>
                        {KINDS[entry.kind]} · {entry.detail}
                      </TD>
                      <TD numeric>{money(entry.amount)}</TD>
                      <TD>
                        {entry.kind !== 'PAYMENT' ? null : entry.voided ? (
                          <span className="text-xs text-muted-foreground">
                            Anulado
                          </span>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setPrinting(entry)}
                            >
                              Recibo
                            </Button>
                            {can('cash.adjust') && sessions.data?.length ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setVoiding(entry)}
                              >
                                Anular
                              </Button>
                            ) : null}
                          </div>
                        )}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">
                Sin movimientos al fiado.
              </p>
            )}
          </div>
        )
      }
    </QueryState>
  );
}
