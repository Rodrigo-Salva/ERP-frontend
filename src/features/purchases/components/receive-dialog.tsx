'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { compareDecimal, isDecimal, subtractDecimal } from '@/lib/decimal';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { formatQuantity } from '@/lib/money';
import {
  money as moneySchema,
  quantity as quantitySchema,
} from '@/lib/schemas/common';
import { purchasesPrefix, receiveOrder } from '../api';
import type { PurchaseOrder } from '../types';

export function ReceiveDialog({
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
      title="Recibir mercadería"
      description="Indica lo que llegó y su costo real. Puedes recibir en varias entregas."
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
  const { organizationId, locale } = useOrganization();
  const idem = useIdempotency();
  const [credit, setCredit] = useState(false);
  const [dueOn, setDueOn] = useState('');
  const pending = (lineId: string) => {
    const line = order.lines.find((l) => l.id === lineId)!;
    return subtractDecimal(line.quantity, line.received);
  };
  const [expiry, setExpiry] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<
    Record<string, { quantity: string; unitCost: string }>
  >(() =>
    Object.fromEntries(
      order.lines.map((l) => [
        l.id,
        {
          quantity: subtractDecimal(l.quantity, l.received),
          unitCost: l.unitCost,
        },
      ]),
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
      compareDecimal(row.quantity, pending(line.id)) > 0,
  );

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        ...(credit ? { credit } : {}),
        ...(credit && dueOn ? { dueOn } : {}),
        lines: chosen.map(({ line, row }) => ({
          lineId: line.id,
          quantity: row.quantity,
          unitCost: row.unitCost,
          ...(expiry[line.id] ? { expiresOn: expiry[line.id] } : {}),
        })),
      };
      return receiveOrder(organizationId, order.id, body, idem.keyFor(body));
    },
    invalidate: [
      purchasesPrefix(organizationId),
      ['organizations', organizationId, 'inventory'],
    ],
    successMessage: 'Recepción registrada',
    onSuccess: () => {
      idem.renew();
      onClose();
    },
  });

  return (
    <div className="space-y-3">
      {order.lines.map((line) => {
        const left = pending(line.id);
        const row = rows[line.id]!;
        const done = compareDecimal(left, '0') <= 0;
        return (
          <div
            key={line.id}
            className="grid items-center gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_6rem_7rem]"
          >
            <div className="text-sm">
              <p className="font-medium">{line.name ?? line.sku}</p>
              <p className="text-xs text-muted-foreground">
                Pedidas {formatQuantity(line.quantity, locale)} · recibidas{' '}
                {formatQuantity(line.received, locale)} · pendientes{' '}
                {formatQuantity(left, locale)}
              </p>
            </div>
            <Input
              aria-label={`Cantidad recibida de ${line.name ?? line.sku}`}
              inputMode="decimal"
              disabled={done}
              value={done ? '0' : row.quantity}
              aria-invalid={
                isDecimal(row.quantity) &&
                compareDecimal(row.quantity, left) > 0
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
              aria-label={`Costo real de ${line.name ?? line.sku}`}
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
            {done ? null : (
              <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-3">
                Vence el (opcional)
                <Input
                  type="date"
                  aria-label={`Vencimiento de ${line.name ?? line.sku}`}
                  value={expiry[line.id] ?? ''}
                  onChange={(e) =>
                    setExpiry({ ...expiry, [line.id]: e.target.value })
                  }
                  className="w-44"
                />
              </label>
            )}
          </div>
        );
      })}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={credit}
          onChange={(e) => setCredit(e.target.checked)}
        />
        Compra al crédito: queda como deuda con {order.supplierName}
      </label>
      {credit ? (
        <label className="flex items-center gap-2 text-sm">
          Pagar antes del (opcional)
          <Input
            type="date"
            aria-label="Pagar antes del"
            value={dueOn}
            onChange={(e) => setDueOn(e.target.value)}
            className="w-44"
          />
          <span className="text-xs text-muted-foreground">
            Si lo dejas vacío se usa el plazo del proveedor.
          </span>
        </label>
      ) : null}
      <p className="text-xs text-muted-foreground">
        El costo recibido actualiza el costo promedio del inventario; las
        recepciones anteriores no cambian.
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
          disabled={chosen.length === 0 || invalid || mutation.isPending}
        >
          {mutation.isPending ? 'Registrando…' : 'Registrar recepción'}
        </Button>
      </div>
    </div>
  );
}
