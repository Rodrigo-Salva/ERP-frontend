'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useBranches } from '@/lib/queries/reference';
import { optionalText, requiredText } from '@/lib/schemas/common';
import {
  appointmentsPrefix,
  fetchProfessionals,
  professionalsKey,
  saveProfessional,
} from '../api';
import type { Professional } from '../types';

/** Lunes a domingo, en el orden en que se muestran; el número es el día de la semana (0 = domingo). */
const DAYS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mié' },
  { value: 4, label: 'Jue' },
  { value: 5, label: 'Vie' },
  { value: 6, label: 'Sáb' },
  { value: 0, label: 'Dom' },
];
const dayNames = (days: number[]) =>
  DAYS.filter((d) => days.includes(d.value))
    .map((d) => d.label)
    .join(', ');

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Usa HH:MM (24 h)');
const schema = z
  .object({
    name: requiredText('el nombre'),
    phone: optionalText(40),
    branchId: z.string().min(1, 'Elige la sede'),
    workStart: hhmm,
    workEnd: hhmm,
    workDays: z.array(z.number()).min(1, 'Marca al menos un día'),
  })
  .refine((v) => v.workStart < v.workEnd, {
    path: ['workEnd'],
    message: 'Debe ser posterior a la entrada',
  });
type Values = z.input<typeof schema>;

export function ProfessionalsPanel() {
  const { organizationId } = useOrganization();
  const branches = useBranches(organizationId);
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Professional | 'new' | null>(null);
  const params = { limit: 100, status: archived ? 'archived' : undefined };
  const query = useQuery({
    queryKey: professionalsKey(organizationId, params),
    queryFn: ({ signal }) => fetchProfessionals(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (p: Professional) =>
      saveProfessional(organizationId, { archived: !p.archivedAt }, p.id),
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: 'Profesional actualizado',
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
          Nuevo profesional
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin profesionales"
            description="Registra a quien atiende y en qué horario, para poder darle citas."
          />
        }
      >
        {(data) => (
          <Table>
            <THead>
              <TR>
                <TH>Profesional</TH>
                <TH>Horario</TH>
                <TH>Días</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {data.items.map((p) => (
                <TR key={p.id}>
                  <TD>
                    <span className="font-medium">{p.name}</span>{' '}
                    {p.archivedAt ? <Badge>Archivado</Badge> : null}
                    {p.phone ? (
                      <span className="block text-xs text-muted-foreground">
                        {p.phone}
                      </span>
                    ) : null}
                  </TD>
                  <TD>
                    {p.workStart} – {p.workEnd}
                  </TD>
                  <TD>{dayNames(p.workDays)}</TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      {!p.archivedAt ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(p)}
                        >
                          Editar
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(p)}
                      >
                        {p.archivedAt ? 'Restaurar' : 'Archivar'}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
      </QueryState>
      <ProfessionalDialog
        editing={editing}
        branches={(branches.data ?? []).filter((b) => !b.archivedAt)}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function ProfessionalDialog({
  editing,
  branches,
  onClose,
}: {
  editing: Professional | 'new' | null;
  branches: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const professional = editing && editing !== 'new' ? editing : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      branchId: '',
      workStart: '09:00',
      workEnd: '18:00',
      workDays: [1, 2, 3, 4, 5, 6],
    },
  });
  const errors = form.formState.errors;
  const onlyBranch = branches.length === 1 ? branches[0]!.id : '';

  useEffect(() => {
    if (editing === null) return;
    form.reset({
      name: professional?.name ?? '',
      phone: professional?.phone ?? '',
      branchId: professional?.branchId ?? onlyBranch,
      workStart: professional?.workStart ?? '09:00',
      workEnd: professional?.workEnd ?? '18:00',
      workDays: professional?.workDays ?? [1, 2, 3, 4, 5, 6],
    });
  }, [editing, professional, onlyBranch, form]);

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      const hours = {
        name: v.name,
        phone: v.phone ?? null,
        workStart: v.workStart,
        workEnd: v.workEnd,
        workDays: v.workDays,
      };
      // La sede no se cambia al editar: las citas ya dadas dependen de ella.
      return saveProfessional(
        organizationId,
        professional ? hours : { ...hours, branchId: v.branchId },
        professional?.id,
      );
    },
    invalidate: [appointmentsPrefix(organizationId)],
    successMessage: professional
      ? 'Profesional actualizado'
      : 'Profesional creado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open={editing !== null}
      onClose={onClose}
      title={professional ? 'Editar profesional' : 'Nuevo profesional'}
      pending={mutation.isPending}
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <FormField id="p-name" label="Nombre" error={errors.name?.message}>
        <Input id="p-name" {...form.register('name')} />
      </FormField>
      <FormField id="p-phone" label="Teléfono" error={errors.phone?.message}>
        <Input id="p-phone" {...form.register('phone')} />
      </FormField>
      {!professional ? (
        <FormField id="p-branch" label="Sede" error={errors.branchId?.message}>
          <Select id="p-branch" {...form.register('branchId')}>
            <option value="">Elige la sede…</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <FormField
          id="p-start"
          label="Entrada (HH:MM)"
          error={errors.workStart?.message}
        >
          <Input id="p-start" {...form.register('workStart')} />
        </FormField>
        <FormField
          id="p-end"
          label="Salida (HH:MM)"
          error={errors.workEnd?.message}
        >
          <Input id="p-end" {...form.register('workEnd')} />
        </FormField>
      </div>
      <Controller
        control={form.control}
        name="workDays"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">
              Días que atiende
            </legend>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((d) => (
                <label
                  key={d.value}
                  className="flex items-center gap-1 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={field.value.includes(d.value)}
                    onChange={(e) =>
                      field.onChange(
                        e.target.checked
                          ? [...field.value, d.value]
                          : field.value.filter((v) => v !== d.value),
                      )
                    }
                  />
                  {d.label}
                </label>
              ))}
            </div>
            {errors.workDays ? (
              <p role="alert" className="mt-1 text-xs text-danger">
                {errors.workDays.message}
              </p>
            ) : null}
          </fieldset>
        )}
      />
    </FormDialog>
  );
}
