'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import {
  compareDecimal,
  isDecimal,
  multiplyDecimal,
  subtractDecimal,
  addDecimal,
} from '@/lib/decimal';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { formatQuantity } from '@/lib/money';
import { cashKeys, useOpenCashSessions } from '@/lib/queries/cash';
import {
  money as moneySchema,
  quantity as quantitySchema,
} from '@/lib/schemas/common';
import { giveBackOrder, purchasesPrefix } from '../api';
import type { PurchaseOrder } from '../types';

export function ReturnDialog({
  order,
  onClose,
}: {
  order: PurchaseOrder | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={order !== null}
      onClose={onClose}
      title="Devolver al proveedor"
      description="Lo devuelto sale del inventario. Primero reduce lo que le debes; si ya no debes, te lo reembolsa."
      className="w-[min(94vw,46rem)]"
      confirmOnClose
    >
      {(requestClose) =>
        order ? (
          <Body
            key={order.id}
            order={order}
            onClose={onClose}
            onCancel={requestClose}
          />
        ) : null
      }
    </Dialog>
  );
}

function Body({
  order,
  onClose,
  onCancel,
}: {
  order: PurchaseOrder;
  onClose: () => void;
  onCancel: () => void;
}) {
  const { organizationId, locale, money, dateTime } = useOrganization();
  const idem = useIdempotency();
  const sessions = useOpenCashSessions(organizationId);
  // '' = si hay reembolso, no entra a ninguna caja.
  const [session, setSession] = useState('');
  const [reason, setReason] = useState('');
  const left = (lineId: string) => {
    const line = order.lines.find((l) => l.id === lineId)!;
    return subtractDecimal(line.received, line.returned);
  };
  const [rows, setRows] = useState<
    Record<string, { quantity: string; unitCost: string }>
  >(() =>
    Object.fromEntries(
      order.lines.map((l) => [l.id, { quantity: '', unitCost: l.unitCost }]),
    ),
  );

  const chosen = order.lines
    .map((l) => ({ line: l, row: rows[l.id]! }))
    .filter(
      ({ row }) =>
        isDecimal(row.quantity) && compareDecimal(row.quantity, '0') > 0,
    );
  const invalid = chosen.some(
    ({ line, row }) =>
      !quantitySchema.safeParse(row.quantity).success ||
      !moneySchema.safeParse(row.unitCost).success ||
      compareDecimal(row.quantity, left(line.id)) > 0,
  );
  const total = chosen.reduce(
    (sum, { row }) =>
      addDecimal(sum, multiplyDecimal(row.quantity, row.unitCost)),
    '0',
  );

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        reason: reason.trim(),
        ...(session ? { cashSessionId: session } : {}),
        lines: chosen.map(({ line, row }) => ({
          lineId: line.id,
          quantity: row.quantity,
          unitCost: row.unitCost,
        })),
      };
      return giveBackOrder(organizationId, order.id, body, idem.keyFor(body));
    },
    invalidate: [
      purchasesPrefix(organizationId),
      ['organizations', organizationId, 'inventory'],
      cashKeys.all(organizationId),
    ],
    successMessage: 'Devolución registrada',
    onSuccess: () => {
      idem.renew();
      onClose();
    },
  });

  return (
    <div className="space-y-3">
      {order.lines.map((line) => {
        const pending = left(line.id);
        const row = rows[line.id]!;
        const done = compareDecimal(pending, '0') <= 0;
        return (
          <div
            key={line.id}
            className="grid items-center gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_6rem_7rem]"
          >
            <div className="text-sm">
              <p className="font-medium">{line.name ?? line.sku}</p>
              <p className="text-xs text-muted-foreground">
                Recibidas {formatQuantity(line.received, locale)} · ya devueltas{' '}
                {formatQuantity(line.returned, locale)} · se pueden devolver{' '}
                {formatQuantity(pending, locale)}
              </p>
            </div>
            <Input
              aria-label={`Cantidad a devolver de ${line.name ?? line.sku}`}
              inputMode="decimal"
              disabled={done}
              value={done ? '' : row.quantity}
              aria-invalid={
                isDecimal(row.quantity) &&
                compareDecimal(row.quantity, pending) > 0
              }
              onChange={(e) =>
                setRows({
                  ...rows,
                  [line.id]: { ...row, quantity: e.target.value },
                })
              }
              className="text-right"
            />
            <Input
              aria-label={`Costo de ${line.name ?? line.sku}`}
              inputMode="decimal"
              disabled={done}
              value={row.unitCost}
              onChange={(e) =>
                setRows({
                  ...rows,
                  [line.id]: { ...row, unitCost: e.target.value },
                })
              }
              className="text-right"
            />
          </div>
        );
      })}
      <FormField id="return-reason" label="Motivo">
        <Input
          id="return-reason"
          required
          minLength={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
      {sessions.data?.length ? (
        <FormField
          id="return-session"
          label="Si te reembolsan dinero, ¿entra a una caja?"
        >
          <Select
            id="return-session"
            value={session}
            onChange={(e) => setSession(e.target.value)}
          >
            <option value="">No, queda fuera de la caja</option>
            {sessions.data.map((s) => (
              <option key={s.id} value={s.id}>
                Caja abierta el {dateTime(s.createdAt)}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      <p role="status" className="text-sm">
        Valor devuelto: {money(total)}
      </p>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={onCancel}
          disabled={mutation.isPending}
        >
          Cancelar
        </Button>
        <Button
          onClick={() => mutation.mutate()}
          disabled={
            chosen.length === 0 ||
            invalid ||
            reason.trim().length < 3 ||
            mutation.isPending
          }
        >
          {mutation.isPending ? 'Registrando…' : 'Registrar devolución'}
        </Button>
      </div>
    </div>
  );
}
