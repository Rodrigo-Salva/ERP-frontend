'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  archiveCoupon,
  createCoupon,
  fetchCoupons,
  settingsKey,
  settingsPrefix,
} from '../api';

const schema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{2,29}$/, 'De 3 a 30: letras, números, guion'),
  percent: z
    .string()
    .trim()
    .regex(/^(100|[1-9]?\d)(\.\d{1,2})?$/, 'Entre 0 y 100')
    .refine((v) => Number(v) > 0, 'Debe ser mayor que 0'),
  validUntil: z.string(),
  maxUses: z.string().regex(/^\d{0,7}$/, 'Un número entero'),
});
type Values = z.input<typeof schema>;

/** Códigos de descuento que el cajero escribe en el punto de venta. */
export function CouponsPanel() {
  const { organizationId } = useOrganization();
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: settingsKey(organizationId, 'coupons'),
    queryFn: ({ signal }) => fetchCoupons(organizationId, signal),
  });
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { code: '', percent: '', validUntil: '', maxUses: '' },
  });
  const errors = form.formState.errors;
  const create = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      return createCoupon(organizationId, {
        code: v.code,
        percent: v.percent,
        ...(v.validUntil ? { validUntil: v.validUntil } : {}),
        ...(v.maxUses ? { maxUses: Number(v.maxUses) } : {}),
      });
    },
    invalidate: [settingsPrefix(organizationId)],
    successMessage: 'Cupón creado',
    onSuccess: () => {
      form.reset();
      setOpen(false);
    },
  });
  const archive = useApiMutation({
    mutationFn: (v: { id: string; archived: boolean }) =>
      archiveCoupon(organizationId, v.id, v.archived),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: 'Cupón actualizado',
  });

  return (
    <div className="max-w-2xl space-y-4">
      <Card className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Cupones de descuento</h2>
            <p className="text-sm text-muted-foreground">
              El cajero escribe el código en el punto de venta y se descuenta
              ese porcentaje en toda la venta. Cada venta gasta un uso.
            </p>
          </div>
          <Button onClick={() => setOpen((v) => !v)} variant="outline">
            {open ? 'Cerrar' : 'Nuevo cupón'}
          </Button>
        </div>
        {open ? (
          <form
            onSubmit={form.handleSubmit((v) => create.mutate(v))}
            noValidate
            className="grid gap-3 sm:grid-cols-4"
          >
            <FormField id="cp-code" label="Código" error={errors.code?.message}>
              <Input
                id="cp-code"
                className="uppercase"
                {...form.register('code')}
              />
            </FormField>
            <FormField
              id="cp-pct"
              label="Descuento (%)"
              error={errors.percent?.message}
            >
              <Input
                id="cp-pct"
                inputMode="decimal"
                {...form.register('percent')}
              />
            </FormField>
            <FormField
              id="cp-until"
              label="Vence (opcional)"
              error={errors.validUntil?.message}
            >
              <Input
                id="cp-until"
                type="date"
                {...form.register('validUntil')}
              />
            </FormField>
            <FormField
              id="cp-max"
              label="Usos máximos (opcional)"
              error={errors.maxUses?.message}
            >
              <Input
                id="cp-max"
                inputMode="numeric"
                {...form.register('maxUses')}
              />
            </FormField>
            <div className="sm:col-span-4">
              <Button type="submit" disabled={create.isPending}>
                Crear cupón
              </Button>
            </div>
          </form>
        ) : null}
      </Card>
      <QueryState query={query}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyBlock
              title="Sin cupones"
              description="Crea uno para dar descuentos con un código."
            />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
              {items.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3"
                >
                  <div>
                    <p className="font-mono font-medium">{c.code}</p>
                    <p className="text-xs text-muted-foreground">
                      {Number(c.percent)} % · usos {c.uses}
                      {c.maxUses ? ` de ${c.maxUses}` : ''}
                      {c.validUntil
                        ? ` · hasta ${c.validUntil.slice(0, 10)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {c.archivedAt ? (
                      <Badge>Archivado</Badge>
                    ) : (
                      <Badge tone="success">Activo</Badge>
                    )}
                    <Button
                      variant="outline"
                      onClick={() =>
                        archive.mutate({ id: c.id, archived: !c.archivedAt })
                      }
                      disabled={archive.isPending}
                    >
                      {c.archivedAt ? 'Reactivar' : 'Archivar'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </div>
  );
}
