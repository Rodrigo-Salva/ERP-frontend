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
import { Select } from '@/components/ui/forms/select';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useBranches } from '@/lib/queries/reference';
import {
  money as moneySchema,
  optionalText,
  requiredText,
} from '@/lib/schemas/common';
import {
  employeesKey,
  fetchEmployees,
  fetchProfessionalOptions,
  fetchUserOptions,
  payrollPrefix,
  saveEmployee,
} from '../api';
import type { Employee } from '../types';
import { ScheduleFields } from './schedule-fields';
import { scheduleOf, scheduleSchema, shiftsFrom } from '../schedule';

const schema = z.object({
  name: requiredText('el nombre'),
  position: optionalText(80),
  phone: optionalText(40),
  branchId: z.string().min(1, 'Elige la sede'),
  baseSalary: moneySchema,
  schedule: scheduleSchema,
  overtimeMultiplier: z
    .string()
    .trim()
    .regex(
      /^\d{1,2}(\.\d{1,2})?$/,
      'Ingresa un número, p. ej. 1.5 (0 = no se paga)',
    )
    .refine((v) => Number(v) <= 10, 'Máximo 10'),
  dailyHours: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,2})?$/, 'Ingresa las horas, p. ej. 8')
    .refine((v) => Number(v) >= 1 && Number(v) <= 24, 'Entre 1 y 24 horas'),
  lateToleranceMin: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, 'Ingresa los minutos (0 a 120)')
    .refine((v) => Number(v) <= 120, 'Máximo 120 minutos'),
  commissionRate: z
    .string()
    .trim()
    .regex(/^(\d{1,3})(\.\d{1,2})?$/, 'Ingresa un porcentaje de 0 a 100')
    .refine((v) => Number(v) <= 100, 'Máximo 100 %'),
  professionalId: z.string(),
  userId: z.string(),
});
type Values = z.input<typeof schema>;

export function EmployeesPanel() {
  const { organizationId, money } = useOrganization();
  const branches = useBranches(organizationId);
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Employee | 'new' | null>(null);
  const params = { limit: 100, status: archived ? 'archived' : undefined };
  const query = useQuery({
    queryKey: employeesKey(organizationId, params),
    queryFn: ({ signal }) => fetchEmployees(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (e: Employee) =>
      saveEmployee(organizationId, { archived: !e.archivedAt }, e.id),
    invalidate: [payrollPrefix(organizationId)],
    successMessage: 'Empleado actualizado',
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
          Nuevo empleado
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin personal"
            description="Registra a quienes trabajan contigo y su sueldo mensual para llevar su asistencia."
          />
        }
      >
        {(data) => (
          <Table>
            <THead>
              <TR>
                <TH>Empleado</TH>
                <TH>Cargo</TH>
                <TH numeric>Sueldo mensual</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {data.items.map((e) => (
                <TR key={e.id}>
                  <TD>
                    <span className="font-medium">{e.name}</span>{' '}
                    {e.archivedAt ? <Badge>Archivado</Badge> : null}
                    {e.phone ? (
                      <span className="block text-xs text-muted-foreground">
                        {e.phone}
                      </span>
                    ) : null}
                  </TD>
                  <TD>{e.position ?? '—'}</TD>
                  <TD numeric>{money(e.baseSalary)}</TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      {!e.archivedAt ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(e)}
                        >
                          Editar
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(e)}
                      >
                        {e.archivedAt ? 'Restaurar' : 'Archivar'}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
      </QueryState>
      <EmployeeDialog
        editing={editing}
        branches={(branches.data ?? []).filter((b) => !b.archivedAt)}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function EmployeeDialog({
  editing,
  branches,
  onClose,
}: {
  editing: Employee | 'new' | null;
  branches: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const { organizationId, isAdmin: canAdmin } = useOrganization();
  const employee = editing && editing !== 'new' ? editing : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      position: '',
      phone: '',
      branchId: '',
      baseSalary: '',
      schedule: scheduleOf(null),
      lateToleranceMin: '5',
      overtimeMultiplier: '0',
      dailyHours: '8',
      commissionRate: '0',
      professionalId: '',
      userId: '',
    },
  });
  const professionals = useQuery({
    queryKey: ['organizations', organizationId, 'payroll', 'professionals'],
    queryFn: ({ signal }) => fetchProfessionalOptions(organizationId, signal),
    enabled: editing !== null,
  });
  // Solo quien administra la tienda puede listar a sus usuarios.
  const users = useQuery({
    queryKey: ['organizations', organizationId, 'payroll', 'users'],
    queryFn: ({ signal }) => fetchUserOptions(organizationId, signal),
    enabled: editing !== null && canAdmin,
    retry: false,
  });
  const errors = form.formState.errors;
  const onlyBranch = branches.length === 1 ? branches[0]!.id : '';

  useEffect(() => {
    if (editing === null) return;
    form.reset({
      name: employee?.name ?? '',
      position: employee?.position ?? '',
      phone: employee?.phone ?? '',
      branchId: employee?.branchId ?? onlyBranch,
      baseSalary: employee ? String(Number(employee.baseSalary)) : '',
      schedule: scheduleOf(employee),
      lateToleranceMin: String(employee?.lateToleranceMin ?? 5),
      overtimeMultiplier: String(Number(employee?.overtimeMultiplier ?? 0)),
      dailyHours: String(Number(employee?.dailyHours ?? 8)),
      commissionRate: String(Number(employee?.commissionRate ?? 0)),
      professionalId: employee?.professionalId ?? '',
      userId: employee?.userId ?? '',
    });
  }, [editing, employee, onlyBranch, form]);

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      const data = {
        name: v.name,
        position: v.position ?? null,
        phone: v.phone ?? null,
        baseSalary: v.baseSalary,
        // Los turnos por día reemplazan a la entrada única de las fichas antiguas.
        shiftStart: null,
        shifts: (
          shiftsFrom(v.schedule) as {
            shifts: Record<string, { start: string; end?: string }> | null;
          }
        ).shifts,
        lateToleranceMin: Number(v.lateToleranceMin),
        overtimeMultiplier: v.overtimeMultiplier,
        dailyHours: v.dailyHours,
        commissionRate: v.commissionRate,
        professionalId: v.professionalId || null,
        ...(canAdmin ? { userId: v.userId || null } : {}),
      };
      // La sede no se cambia al editar.
      return saveEmployee(
        organizationId,
        employee ? data : { ...data, branchId: v.branchId },
        employee?.id,
      );
    },
    invalidate: [payrollPrefix(organizationId)],
    successMessage: employee ? 'Empleado actualizado' : 'Empleado creado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open={editing !== null}
      onClose={onClose}
      title={employee ? 'Editar empleado' : 'Nuevo empleado'}
      pending={mutation.isPending}
      onSubmit={form.handleSubmit((values) => {
        const result = shiftsFrom(values.schedule);
        if ('error' in result) {
          form.setError('root.schedule', { message: result.error });
          return;
        }
        form.clearErrors('root.schedule');
        mutation.mutate(values);
      })}
    >
      <FormField id="e-name" label="Nombre" error={errors.name?.message}>
        <Input id="e-name" {...form.register('name')} />
      </FormField>
      <FormField id="e-position" label="Cargo" error={errors.position?.message}>
        <Input id="e-position" {...form.register('position')} />
      </FormField>
      <FormField id="e-phone" label="Teléfono" error={errors.phone?.message}>
        <Input id="e-phone" {...form.register('phone')} />
      </FormField>
      {!employee ? (
        <FormField id="e-branch" label="Sede" error={errors.branchId?.message}>
          <Select id="e-branch" {...form.register('branchId')}>
            <option value="">Elige la sede…</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      <FormField
        id="e-salary"
        label="Sueldo mensual"
        error={errors.baseSalary?.message}
      >
        <Input
          id="e-salary"
          inputMode="decimal"
          {...form.register('baseSalary')}
        />
      </FormField>
      <ScheduleFields
        form={form as never}
        error={errors.root?.schedule?.message}
      />
      <div className="grid grid-cols-3 gap-3">
        <FormField
          id="e-tolerance"
          label="Tolerancia (minutos)"
          error={errors.lateToleranceMin?.message}
        >
          <Input
            id="e-tolerance"
            inputMode="numeric"
            {...form.register('lateToleranceMin')}
          />
        </FormField>
        <FormField
          id="e-overtime"
          label="Pago hora extra (×)"
          error={errors.overtimeMultiplier?.message}
        >
          <Input
            id="e-overtime"
            inputMode="decimal"
            {...form.register('overtimeMultiplier')}
          />
        </FormField>
        <FormField
          id="e-hours"
          label="Horas por jornada"
          error={errors.dailyHours?.message}
        >
          <Input
            id="e-hours"
            inputMode="decimal"
            {...form.register('dailyHours')}
          />
        </FormField>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        La hora extra vale el sueldo ÷ 30 ÷ horas por jornada, por el
        multiplicador (1.25, 1.5…). Con 0 las horas extra se anotan pero no se
        pagan.
      </p>
      <fieldset className="space-y-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-medium">Comisión</legend>
        <FormField
          id="e-commission"
          label="Comisión (%)"
          error={errors.commissionRate?.message}
        >
          <Input
            id="e-commission"
            inputMode="decimal"
            {...form.register('commissionRate')}
          />
        </FormField>
        <FormField id="e-professional" label="Profesional de la agenda">
          <Select id="e-professional" {...form.register('professionalId')}>
            <option value="">Ninguno</option>
            {(professionals.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>
        {canAdmin ? (
          <FormField id="e-user" label="Usuario del sistema">
            <Select id="e-user" {...form.register('userId')}>
              <option value="">Ninguno</option>
              {(users.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Gana ese % de lo cobrado (menos devoluciones) en las citas que atiende
          su profesional y en las ventas que registra su usuario. Se suma al
          sueldo del mes.
        </p>
      </fieldset>
    </FormDialog>
  );
}
