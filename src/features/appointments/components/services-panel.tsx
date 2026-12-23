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
import { money as moneySchema, requiredText } from '@/lib/schemas/common';
import {
  appointmentsPrefix,
  fetchServices,
  saveService,
  servicesKey,
} from '../api';
import type { AppointmentService } from '../types';

const schema = z.object({
  name: requiredText('el nombre'),
  durationMin: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, 'Ingresa los minutos (5 a 480)')
    .refine((v) => Number(v) >= 5 && Number(v) <= 480, 'Entre 5 y 480 minutos'),
  price: moneySchema,
});
type Values = z.input<typeof schema>;

export function ServicesPanel() {
  const { organizationId, money } = useOrganization();
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<AppointmentService | 'new' | null>(
    null,
  );
  const params = { limit: 100, status: archived ? 'archived' : undefined };
  const query = useQuery({
    queryKey: servicesKey(organizationId, params),
    queryFn: ({ signal }) => fetchServices(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (s: AppointmentService) =>
      saveService(organizationId, { archived: !s.archivedAt }, s.id),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Servicio actualizado',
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
          Nuevo servicio
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin servicios"
            description="Crea lo que ofreces (corte, consulta, limpieza…) con su duración y precio."
          />
        }
      >
        {(data) => (
          <Table>
            <THead>
              <TR>
                <TH>Servicio</TH>
                <TH numeric>Duración</TH>
                <TH numeric>Precio</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {data.items.map((s) => (
                <TR key={s.id}>
                  <TD>
                    <span className="font-medium">{s.name}</span>{' '}
                    {s.archivedAt ? <Badge>Archivado</Badge> : null}
                  </TD>
                  <TD numeric>{s.durationMin} min</TD>
                  <TD numeric>{money(s.price)}</TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      {!s.archivedAt ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(s)}
                        >
                          Editar
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(s)}
                      >
                        {s.archivedAt ? 'Restaurar' : 'Archivar'}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
      </QueryState>
      <ServiceDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ServiceDialog({
  editing,
  onClose,
}: {
  editing: AppointmentService | 'new' | null;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const service = editing && editing !== 'new' ? editing : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', durationMin: '30', price: '' },
  });
  const errors = form.formState.errors;

  useEffect(() => {
    if (editing === null) return;
    form.reset({
      name: service?.name ?? '',
      durationMin: String(service?.durationMin ?? 30),
      price: service ? String(Number(service.price)) : '',
    });
  }, [editing, service, form]);

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      return saveService(
        organizationId,
        { name: v.name, durationMin: Number(v.durationMin), price: v.price },
        service?.id,
      );
    },
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: service ? 'Servicio actualizado' : 'Servicio creado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open={editing !== null}
      onClose={onClose}
      title={service ? 'Editar servicio' : 'Nuevo servicio'}
      pending={mutation.isPending}
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <FormField id="s-name" label="Nombre" error={errors.name?.message}>
        <Input id="s-name" {...form.register('name')} />
      </FormField>
      <FormField
        id="s-duration"
        label="Duración (minutos)"
        error={errors.durationMin?.message}
      >
        <Input
          id="s-duration"
          inputMode="numeric"
          {...form.register('durationMin')}
        />
      </FormField>
      <FormField id="s-price" label="Precio" error={errors.price?.message}>
        <Input id="s-price" inputMode="decimal" {...form.register('price')} />
      </FormField>
    </FormDialog>
  );
}
