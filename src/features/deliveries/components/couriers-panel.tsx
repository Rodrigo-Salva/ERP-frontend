'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { optionalText, requiredText } from '@/lib/schemas/common';
import {
  couriersKey,
  deliveriesPrefix,
  fetchCouriers,
  saveCourier,
} from '../api';
import type { Courier } from '../types';

const schema = z.object({
  name: requiredText('el nombre'),
  phone: optionalText(40),
});
type Values = z.input<typeof schema>;

export function CouriersPanel() {
  const { organizationId } = useOrganization();
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Courier | 'new' | null>(null);
  const params = { limit: 100, status: archived ? 'archived' : undefined };
  const query = useQuery({
    queryKey: couriersKey(organizationId, params),
    queryFn: ({ signal }) => fetchCouriers(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (c: Courier) =>
      saveCourier(organizationId, { archived: !c.archivedAt }, c.id),
    invalidate: [deliveriesPrefix(organizationId)],
    successMessage: 'Repartidor actualizado',
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={archived ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setArchived(!archived)}
        >
          {archived ? 'Viendo archivados' : 'Ver archivados'}
        </Button>
        <Button className="ml-auto" onClick={() => setEditing('new')}>
          Nuevo repartidor
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin repartidores"
            description="Registra a quien lleva tus pedidos para poder asignárselos."
          />
        }
      >
        {(data) => (
          <Table>
            <THead>
              <TR>
                <TH>Repartidor</TH>
                <TH>Teléfono</TH>
                <TH numeric>Pedidos abiertos</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {data.items.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <span className="font-medium">{c.name}</span>{' '}
                    {c.archivedAt ? <Badge>Archivado</Badge> : null}
                  </TD>
                  <TD>{c.phone ?? '—'}</TD>
                  <TD numeric>{c.openOrders}</TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      {!c.archivedAt ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(c)}
                        >
                          Editar
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(c)}
                      >
                        {c.archivedAt ? 'Restaurar' : 'Archivar'}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
      </QueryState>
      <CourierDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function CourierDialog({
  editing,
  onClose,
}: {
  editing: Courier | 'new' | null;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const courier = editing && editing !== 'new' ? editing : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '' },
  });
  const errors = form.formState.errors;

  useEffect(() => {
    if (editing === null) return;
    form.reset({ name: courier?.name ?? '', phone: courier?.phone ?? '' });
  }, [editing, courier, form]);

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      return saveCourier(
        organizationId,
        { name: v.name, phone: v.phone ?? null },
        courier?.id,
      );
    },
    invalidate: [deliveriesPrefix(organizationId)],
    successMessage: courier ? 'Repartidor actualizado' : 'Repartidor creado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open={editing !== null}
      onClose={onClose}
      title={courier ? 'Editar repartidor' : 'Nuevo repartidor'}
      pending={mutation.isPending}
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <FormField id="c-name" label="Nombre" error={errors.name?.message}>
        <Input id="c-name" {...form.register('name')} />
      </FormField>
      <FormField id="c-phone" label="Teléfono" error={errors.phone?.message}>
        <Input id="c-phone" {...form.register('phone')} />
      </FormField>
    </FormDialog>
  );
}
