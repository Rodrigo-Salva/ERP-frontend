'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { compareDecimal, isDecimal } from '@/lib/decimal';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys } from '@/lib/queries/cash';
import { usePaymentMethods } from '@/lib/queries/reference';
import {
  cancelLayaway,
  dispatchLayaway,
  createLayaway,
  depositLayaway,
  layawaysKey,
  fetchLayaways,
  type Layaway,
} from '../api';
import type { CartLine } from '../cart';

interface Props {
  open: boolean;
  onClose: () => void;
  cart: CartLine[];
  customerId: string;
  warehouseId: string;
  cashSessionId: string;
  /** Pasa el separado al carrito para entregarlo. */
  onDeliver: (layaway: Layaway) => void;
  /** Se separó lo del carrito: hay que vaciarlo. */
  onCreated: () => void;
}

export function LayawaysDialog(props: Props) {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title="Separados"
      description="Aparta lo que el cliente recogerá después, con un adelanto que entra a la caja."
      className="w-[min(94vw,46rem)]"
    >
      {props.open ? <Body {...props} /> : null}
    </Dialog>
  );
}

function Body({
  onClose,
  cart,
  customerId,
  warehouseId,
  cashSessionId,
  onDeliver,
  onCreated,
}: Props) {
  const { organizationId, money, dateTime } = useOrganization();
  const methods = usePaymentMethods(organizationId);
  const active = methods.data?.filter((m) => !m.archivedAt) ?? [];
  const cashMethod = active.find((m) => m.isCash) ?? active[0];
  const idem = useIdempotency();
  const [methodChoice, setMethodChoice] = useState('');
  const methodId = methodChoice || cashMethod?.id || '';
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [address, setAddress] = useState('');
  const [paying, setPaying] = useState<{ id: string; amount: string } | null>(
    null,
  );
  const query = useQuery({
    queryKey: layawaysKey(organizationId),
    queryFn: ({ signal }) => fetchLayaways(organizationId, signal),
  });
  const refresh = [layawaysKey(organizationId), cashKeys.all(organizationId)];

  const dispatch = useApiMutation({
    mutationFn: (l: Layaway) => dispatchLayaway(organizationId, l.id),
    invalidate: [layawaysKey(organizationId)],
    successMessage: 'Pedido en camino',
  });

  const create = useApiMutation({
    mutationFn: () => {
      const body = {
        warehouseId,
        cashSessionId,
        customerId,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(dueDate ? { dueDate } : {}),
        ...(address.trim() ? { delivery: { address: address.trim() } } : {}),
        lines: cart.map((l) => ({
          variantId: l.variantId,
          presentationId: l.presentationId,
          quantity: l.quantity,
          discountRate: l.discountRate,
        })),
        ...(isDecimal(amount) && compareDecimal(amount, '0') > 0
          ? { deposit: { methodId, amount } }
          : {}),
      };
      return createLayaway(organizationId, body, idem.keyFor(body));
    },
    invalidate: refresh,
    successMessage: 'Separado registrado',
    onSuccess: () => {
      idem.renew();
      setAmount('');
      setNote('');
      setAddress('');
      setDueDate('');
      onCreated();
    },
  });
  const deposit = useApiMutation({
    mutationFn: (vars: { id: string; amount: string }) => {
      const body = { methodId, amount: vars.amount, cashSessionId };
      return depositLayaway(
        organizationId,
        vars.id,
        body,
        idem.keyFor({ ...body, id: vars.id }),
      );
    },
    invalidate: refresh,
    successMessage: 'Adelanto registrado',
    onSuccess: () => {
      idem.renew();
      setPaying(null);
    },
  });
  const cancel = useApiMutation({
    mutationFn: (layaway: Layaway) => {
      const body =
        compareDecimal(layaway.deposited, '0') > 0
          ? { methodId, cashSessionId }
          : {};
      return cancelLayaway(
        organizationId,
        layaway.id,
        body,
        idem.keyFor({ ...body, id: layaway.id }),
      );
    },
    invalidate: refresh,
    successMessage: 'Separado cancelado y adelanto devuelto',
    onSuccess: () => idem.renew(),
  });

  const canCreate = cart.length > 0 && customerId !== '';
  return (
    <div className="space-y-5">
      <fieldset className="space-y-2 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">
          Separar la venta actual
        </legend>
        {!canCreate ? (
          <p className="text-sm text-muted-foreground">
            Arma el carrito y elige un cliente para separarlo.
          </p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="space-y-1 text-xs">
                Adelanto
                <Input
                  aria-label="Adelanto"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="text-right"
                />
              </label>
              <label className="space-y-1 text-xs">
                Método
                <Select
                  aria-label="Método del adelanto"
                  value={methodId}
                  onChange={(e) => setMethodChoice(e.target.value)}
                >
                  {active.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="space-y-1 text-xs">
                Lo recoge el
                <Input
                  aria-label="Fecha de recojo"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>
            </div>
            <Input
              aria-label="Dirección de entrega"
              placeholder="Dirección (si es pedido a domicilio)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Input
              aria-label="Nota del separado"
              placeholder="Nota (opcional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              {create.isPending ? 'Guardando…' : 'Separar'}
            </Button>
          </>
        )}
      </fieldset>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Separados abiertos</h3>
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyBlock title="No hay separados abiertos" />}
        >
          {(data) => (
            <ul className="divide-y divide-border rounded-md border border-border">
              {data.items.map((l) => (
                <li key={l.id} className="space-y-2 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {l.customerName} · {money(l.total)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Adelantó {money(l.deposited)} · falta {money(l.balance)}
                        {l.dueDate
                          ? ` · recoge el ${l.dueDate.split('-').reverse().join('/')}`
                          : ''}
                        {' · '}
                        {dateTime(l.createdAt)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {l.lines
                          .map((x) => `${x.quantity} × ${x.name}`)
                          .join(', ')}
                        {l.note ? ` — ${l.note}` : ''}
                      </p>
                      {l.delivery ? (
                        <p className="text-xs font-medium">
                          A domicilio: {l.address}
                          {l.onTheWayAt
                            ? ' · en camino'
                            : ' · pendiente de salir'}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        onClick={() => {
                          onDeliver(l);
                          onClose();
                        }}
                      >
                        Entregar
                      </Button>
                      {l.delivery && !l.onTheWayAt ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={dispatch.isPending}
                          onClick={() => dispatch.mutate(l)}
                        >
                          En camino
                        </Button>
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPaying({ id: l.id, amount: '' })}
                      >
                        Abonar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={cancel.isPending}
                        onClick={() => cancel.mutate(l)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                  {paying?.id === l.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Importe del adelanto"
                        inputMode="decimal"
                        value={paying.amount}
                        onChange={(e) =>
                          setPaying({ id: l.id, amount: e.target.value })
                        }
                        className="w-32 text-right"
                      />
                      <Button
                        size="sm"
                        disabled={
                          deposit.isPending ||
                          !isDecimal(paying.amount) ||
                          compareDecimal(paying.amount, '0') <= 0
                        }
                        onClick={() => deposit.mutate(paying)}
                      >
                        Registrar adelanto
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </QueryState>
        <p className="text-xs text-muted-foreground">
          Abonar y devolver usan el método elegido arriba, sobre la caja
          abierta.
        </p>
      </section>
    </div>
  );
}
