'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { usePaymentMethods } from '@/lib/queries/reference';
import type { Decimal } from '@/lib/api/types';

interface Props {
  open: boolean;
  /** Total estimado con la copia local; null si no hay catálogo guardado. */
  total: Decimal | null;
  onClose: () => void;
  onSave: (payment: { methodId: string; reference?: string }) => void;
}

/** Cobro sin conexión: se anota la venta y se envía sola al volver Internet. */
export function OfflineCheckoutDialog({ open, total, onClose, onSave }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cobrar sin conexión"
      description="No hay conexión con el servidor. Puedes cobrar ahora: la venta se guarda en este equipo y se envía sola cuando vuelva Internet."
    >
      {open ? <Body total={total} onSave={onSave} onClose={onClose} /> : null}
    </Dialog>
  );
}

function Body({
  total,
  onSave,
  onClose,
}: Pick<Props, 'total' | 'onSave' | 'onClose'>) {
  const { organizationId, money } = useOrganization();
  const methods = usePaymentMethods(organizationId);
  const active = methods.data?.filter((m) => !m.archivedAt) ?? [];
  const [chosen, setChosen] = useState('');
  const [reference, setReference] = useState('');
  const methodId =
    chosen || (active.find((m) => m.isCash) ?? active[0])?.id || '';
  const method = active.find((m) => m.id === methodId);
  const needsReference = Boolean(method?.requiresReference);
  const ready = methodId && (!needsReference || reference.trim());

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-muted p-3 text-sm">
        <p className="font-semibold">
          Total estimado: {total ? money(total) : 'sin calcular'}
        </p>
        <p className="text-muted-foreground">
          {total
            ? 'Es una estimación con los precios guardados en este equipo. Al enviarse, el sistema recalcula con los precios y el stock reales y te avisa si el total cambió.'
            : 'No hay catálogo guardado en este equipo; el sistema calculará el total al enviarse.'}
        </p>
      </div>
      {active.length === 0 ? (
        <p role="alert" className="text-sm text-destructive">
          No hay métodos de pago guardados. Vuelve a intentarlo cuando haya
          conexión.
        </p>
      ) : (
        <>
          <FormField id="off-method" label="Método de pago">
            <Select
              id="off-method"
              value={methodId}
              onChange={(e) => setChosen(e.target.value)}
            >
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </FormField>
          {needsReference ? (
            <FormField id="off-ref" label="Número de operación">
              <Input
                id="off-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </FormField>
          ) : null}
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Sin conexión solo se aceptan ventas pagadas completas con un método. Las
        ventas al fiado, con puntos o de un separado requieren conexión.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          disabled={!ready}
          onClick={() =>
            onSave({
              methodId,
              ...(needsReference ? { reference: reference.trim() } : {}),
            })
          }
        >
          Guardar venta
        </Button>
      </div>
    </div>
  );
}
