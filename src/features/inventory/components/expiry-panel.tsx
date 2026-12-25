'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import {
  VariantPicker,
  type PickedVariant,
} from '@/components/shared/variant-picker';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/data/badge';
import { ClientPaged } from '@/components/ui/data/client-paged';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { formatQuantity } from '@/lib/money';
import { useWarehouses } from '@/lib/queries/reference';
import { quantity as quantitySchema } from '@/lib/schemas/common';
import { inventoryKey, inventoryPrefix } from '../api';

interface Expiring {
  id: string;
  sku: string;
  name: string;
  warehouseName: string;
  expiresOn: string;
  quantity: string;
  expired: boolean;
}

/** AAAA-MM-DD → DD/MM/AAAA, sin pasar por zonas horarias. */
const shortDate = (day: string) => day.split('-').reverse().join('/');

export function ExpiryPanel({ branchId }: { branchId?: string }) {
  const { organizationId, locale, isManager } = useOrganization();
  const [days, setDays] = useState('30');
  const [adding, setAdding] = useState(false);
  const [writingOff, setWritingOff] = useState<Expiring | null>(null);
  const base = `/organizations/${organizationId}/inventory`;
  const query = useQuery({
    queryKey: inventoryKey(organizationId, 'expiring', { days, branchId }),
    queryFn: ({ signal }) =>
      api.get<{ items: Expiring[] }>(`${base}/expiring`, {
        query: { days, branchId },
        signal,
      }),
  });
  const dismiss = useApiMutation({
    mutationFn: (id: string) =>
      api.post<unknown>(`${base}/expiry/${id}/dismiss`, { body: {} }),
    invalidate: [inventoryPrefix(organizationId)],
    successMessage: 'Ya no se avisará de ese lote',
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-56">
          <Select
            aria-label="Plazo de vencimiento"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          >
            <option value="7">Vencen en 7 días</option>
            <option value="30">Vencen en 30 días</option>
            <option value="90">Vencen en 90 días</option>
            <option value="365">Vencen en un año</option>
          </Select>
        </div>
        {isManager ? (
          <Button variant="outline" onClick={() => setAdding(true)}>
            Anotar vencimiento
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Las cantidades se calculan suponiendo que vendes primero lo que vence
        antes. Cuando botes lo vencido, dalo de baja aquí: sale del inventario
        como merma y cuenta en tus pérdidas del mes.
      </p>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Nada por vencer"
            description="Anota la fecha al recibir mercadería y aquí verás lo que está por vencer."
          />
        }
      >
        {(data) => (
          <ClientPaged items={data.items}>
            {(items) => (
              <Table>
                <THead>
                  <TR>
                    <TH>Artículo</TH>
                    <TH>Almacén</TH>
                    <TH>Vence</TH>
                    <TH numeric>Quedan</TH>
                    {isManager ? <TH>Acciones</TH> : null}
                  </TR>
                </THead>
                <tbody>
                  {items.map((item) => (
                    <TR key={item.id}>
                      <TD>
                        <span className="font-medium">{item.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {item.sku}
                        </span>
                      </TD>
                      <TD>{item.warehouseName}</TD>
                      <TD>
                        {shortDate(item.expiresOn)}{' '}
                        <Badge tone={item.expired ? 'danger' : 'warning'}>
                          {item.expired ? 'Vencido' : 'Por vencer'}
                        </Badge>
                      </TD>
                      <TD numeric>{formatQuantity(item.quantity, locale)}</TD>
                      {isManager ? (
                        <TD>
                          <div className="flex flex-wrap gap-1">
                            <Button
                              variant={item.expired ? 'primary' : 'outline'}
                              size="sm"
                              aria-label={`Dar de baja ${item.name}`}
                              onClick={() => setWritingOff(item)}
                            >
                              Dar de baja
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => dismiss.mutate(item.id)}
                              disabled={dismiss.isPending}
                            >
                              Ya no avisar
                            </Button>
                          </div>
                        </TD>
                      ) : null}
                    </TR>
                  ))}
                </tbody>
              </Table>
            )}
          </ClientPaged>
        )}
      </QueryState>
      {adding ? <AddExpiryDialog onClose={() => setAdding(false)} /> : null}
      {writingOff ? (
        <WriteOffDialog
          key={writingOff.id}
          item={writingOff}
          onClose={() => setWritingOff(null)}
        />
      ) : null}
    </div>
  );
}

/** Saca del inventario lo que queda de un lote y lo anota como merma por vencimiento. */
function WriteOffDialog({
  item,
  onClose,
}: {
  item: Expiring;
  onClose: () => void;
}) {
  const { organizationId, locale } = useOrganization();
  const idem = useIdempotency();
  const [reason, setReason] = useState('');
  const reasonOk = reason.trim() === '' || reason.trim().length >= 3;
  const mutation = useApiMutation({
    mutationFn: () => {
      const body = reason.trim() ? { reason: reason.trim() } : {};
      return api.post<unknown>(
        `/organizations/${organizationId}/inventory/expiry/${item.id}/write-off`,
        { body, idempotencyKey: idem.keyFor(body) },
      );
    },
    invalidate: [inventoryPrefix(organizationId)],
    successMessage: 'Lote dado de baja',
    onSuccess: () => {
      idem.renew();
      onClose();
    },
  });
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Dar de baja por vencimiento"
      description={`${item.name} · ${formatQuantity(item.quantity, locale)} unidades del lote que vence el ${shortDate(item.expiresOn)}. Saldrán del inventario como merma.`}
      submitLabel="Dar de baja"
      pending={mutation.isPending}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (reasonOk) mutation.mutate(undefined);
      }}
    >
      <FormField
        id="writeoff-note"
        label="Nota (opcional)"
        error={reasonOk ? undefined : 'Escribe al menos 3 letras'}
      >
        <Input
          id="writeoff-note"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

function AddExpiryDialog({ onClose }: { onClose: () => void }) {
  const { organizationId } = useOrganization();
  const warehouses = useWarehouses(organizationId);
  const [variant, setVariant] = useState<PickedVariant | null>(null);
  const [chosen, setChosen] = useState('');
  const [amount, setAmount] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const warehouseId = chosen || (warehouses.data?.[0]?.id ?? '');
  const valid =
    variant !== null &&
    warehouseId !== '' &&
    expiresOn !== '' &&
    quantitySchema.safeParse(amount).success;
  const mutation = useApiMutation({
    mutationFn: () =>
      api.post<unknown>(`/organizations/${organizationId}/inventory/expiry`, {
        body: {
          warehouseId,
          variantId: variant!.id,
          quantity: amount,
          expiresOn,
        },
      }),
    invalidate: [inventoryPrefix(organizationId)],
    successMessage: 'Vencimiento anotado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open
      onClose={onClose}
      title="Anotar vencimiento"
      description="Para la mercadería que ya tienes. No cambia las existencias."
      pending={mutation.isPending}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (valid) mutation.mutate(undefined);
      }}
    >
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Artículo</span>
        {variant ? (
          <p className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
            <span>{variant.label}</span>
            <button
              type="button"
              className="text-primary underline"
              onClick={() => setVariant(null)}
            >
              Cambiar
            </button>
          </p>
        ) : (
          <VariantPicker onPick={setVariant} />
        )}
      </div>
      <FormField id="exp-warehouse" label="Almacén">
        <Select
          id="exp-warehouse"
          value={warehouseId}
          onChange={(e) => setChosen(e.target.value)}
        >
          {warehouses.data?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="exp-quantity" label="Cantidad">
          <Input
            id="exp-quantity"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FormField>
        <FormField id="exp-date" label="Vence el">
          <Input
            id="exp-date"
            type="date"
            value={expiresOn}
            onChange={(e) => setExpiresOn(e.target.value)}
          />
        </FormField>
      </div>
    </FormDialog>
  );
}
