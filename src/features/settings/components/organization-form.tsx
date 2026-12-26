'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { QueryState } from '@/components/ui/data/query-state';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { percentage, requiredText } from '@/lib/schemas/common';
import {
  fetchSettings,
  settingsKey,
  settingsPrefix,
  updateSettings,
} from '../api';
import type { OrganizationSettings } from '../types';

const TIER_ROWS = 3;
/** Una fila de nivel: vacía (sin nombre) no cuenta; con nombre pide gasto y porcentaje. */
const tierRow = z
  .object({
    name: z.string().trim().max(80),
    minSpent: z.string().trim(),
    rate: z.string().trim(),
  })
  .superRefine((row, ctx) => {
    if (!row.name) return;
    if (!/^\d{1,12}(\.\d{1,4})?$/.test(row.minSpent))
      ctx.addIssue({
        code: 'custom',
        path: ['minSpent'],
        message: 'Un número',
      });
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(row.rate) || Number(row.rate) > 100)
      ctx.addIssue({
        code: 'custom',
        path: ['rate'],
        message: 'Entre 0 y 100',
      });
  });

const schema = z.object({
  name: requiredText('el nombre'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Código de 3 letras (p. ej. PEN)'),
  locale: requiredText('el idioma/región (p. ej. es-PE)', 35),
  timeZone: requiredText('la zona horaria (p. ej. America/Lima)', 80),
  moneyPrecision: z.string().regex(/^[0-4]$/, 'Entre 0 y 4'),
  taxRate: percentage,
  taxIncluded: z.boolean(),
  discountLimit: percentage,
  loyaltyRate: percentage,
  tiers: z.array(tierRow).length(TIER_ROWS),
  dailyGoal: z
    .string()
    .trim()
    .regex(/^(\d{1,12}(\.\d{1,4})?)?$/, 'Un número')
    .refine((v) => v === '' || Number(v) > 0, 'Debe ser mayor que 0'),
  monthlyGoal: z
    .string()
    .trim()
    .regex(/^(\d{1,12}(\.\d{1,4})?)?$/, 'Un número')
    .refine((v) => v === '' || Number(v) > 0, 'Debe ser mayor que 0'),
  allowNegativeStock: z.boolean(),
  blockExpiredSales: z.boolean(),
  whatsappOrderUpdates: z.boolean(),
  whatsappDebtReminders: z.boolean(),
  whatsappReceipts: z.boolean(),
  whatsappOwnerAlerts: z.boolean(),
  whatsappOwnerPhone: z
    .string()
    .trim()
    .regex(/^(\+?[\d\s().-]{8,40})?$/, 'Un teléfono válido'),
  receiptPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9_-]{0,11}$/,
      'Hasta 12 caracteres: letras, números, guion',
    ),
  catalogSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^([a-z0-9][a-z0-9-]{2,39})?$/,
      'De 3 a 40 caracteres: letras, números y guion',
    ),
});
type Values = z.input<typeof schema>;

export function OrganizationForm() {
  const { organizationId } = useOrganization();
  const query = useQuery({
    queryKey: settingsKey(organizationId, 'organization'),
    queryFn: ({ signal }) => fetchSettings(organizationId, signal),
  });
  return (
    <QueryState query={query}>
      {(settings) => <Form key={settings.id} initial={settings} />}
    </QueryState>
  );
}

function Form({ initial }: { initial: OrganizationSettings }) {
  const { organizationId } = useOrganization();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial.name,
      currency: initial.currency,
      locale: initial.locale,
      timeZone: initial.timeZone,
      moneyPrecision: String(initial.moneyPrecision),
      taxRate: String(Number(initial.taxRate)),
      taxIncluded: initial.taxIncluded,
      discountLimit: String(Number(initial.discountLimit)),
      loyaltyRate: String(Number(initial.loyaltyRate ?? 0)),
      tiers: Array.from({ length: TIER_ROWS }, (_, i) => {
        const tier = initial.loyaltyTiers?.[i];
        return {
          name: tier?.name ?? '',
          minSpent: tier ? String(Number(tier.minSpent)) : '',
          rate: tier ? String(Number(tier.rate)) : '',
        };
      }),
      dailyGoal: initial.dailyGoal ? String(Number(initial.dailyGoal)) : '',
      monthlyGoal: initial.monthlyGoal
        ? String(Number(initial.monthlyGoal))
        : '',
      allowNegativeStock: initial.allowNegativeStock,
      blockExpiredSales: initial.blockExpiredSales,
      whatsappOrderUpdates: initial.whatsappOrderUpdates,
      whatsappDebtReminders: initial.whatsappDebtReminders,
      whatsappReceipts: initial.whatsappReceipts,
      whatsappOwnerAlerts: initial.whatsappOwnerAlerts,
      whatsappOwnerPhone: initial.whatsappOwnerPhone ?? '',
      receiptPrefix: initial.receiptPrefix,
      catalogSlug: initial.catalogSlug ?? '',
    },
  });
  const errors = form.formState.errors;

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      const { tiers, ...rest } = v;
      return updateSettings(organizationId, {
        ...rest,
        loyaltyTiers: tiers
          .filter((t) => t.name)
          .map((t) => ({
            name: t.name,
            minSpent: t.minSpent,
            rate: t.rate,
          })),
        dailyGoal: v.dailyGoal || null,
        monthlyGoal: v.monthlyGoal || null,
        catalogSlug: v.catalogSlug || null,
        whatsappOwnerPhone: v.whatsappOwnerPhone || null,
        moneyPrecision: Number(v.moneyPrecision),
      });
    },
    invalidate: [settingsPrefix(organizationId)],
    successMessage: 'Configuración guardada',
  });

  return (
    <form
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      noValidate
      className="space-y-4"
    >
      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Datos de la tienda</h2>
        <FormField id="o-name" label="Nombre" error={errors.name?.message}>
          <Input id="o-name" {...form.register('name')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="o-currency"
            label="Moneda"
            error={errors.currency?.message}
          >
            <Input
              id="o-currency"
              className="uppercase"
              {...form.register('currency')}
            />
          </FormField>
          <FormField
            id="o-locale"
            label="Idioma / región"
            error={errors.locale?.message}
          >
            <Input id="o-locale" {...form.register('locale')} />
          </FormField>
          <FormField
            id="o-tz"
            label="Zona horaria"
            error={errors.timeZone?.message}
          >
            <Input id="o-tz" {...form.register('timeZone')} />
          </FormField>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Ventas e impuestos</h2>
        <p className="text-sm text-muted-foreground">
          El recibo es interno y no es un comprobante fiscal. Valida las tasas
          con tu asesor local.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="o-precision"
            label="Decimales de la moneda"
            error={errors.moneyPrecision?.message}
          >
            <Input
              id="o-precision"
              inputMode="numeric"
              {...form.register('moneyPrecision')}
            />
          </FormField>
          <FormField
            id="o-tax"
            label="Impuesto (%)"
            error={errors.taxRate?.message}
          >
            <Input
              id="o-tax"
              inputMode="decimal"
              {...form.register('taxRate')}
            />
          </FormField>
          <FormField
            id="o-discount"
            label="Descuento libre hasta (%)"
            error={errors.discountLimit?.message}
          >
            <Input
              id="o-discount"
              inputMode="decimal"
              {...form.register('discountLimit')}
            />
          </FormField>
          <FormField
            id="o-loyalty"
            label="Puntos para clientes (% de lo que compran)"
            error={errors.loyaltyRate?.message}
          >
            <Input
              id="o-loyalty"
              inputMode="decimal"
              {...form.register('loyaltyRate')}
            />
          </FormField>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium">
              Niveles de clientes (opcional)
            </legend>
            <p className="text-xs text-muted-foreground">
              Al gastar el monto indicado, el cliente sube de nivel y gana ese
              porcentaje en vez del general. Deja el nombre vacío para no usar
              la fila.
            </p>
            {Array.from({ length: TIER_ROWS }, (_, i) => (
              <div key={i} className="grid grid-cols-3 gap-2">
                <Input
                  aria-label={`Nivel ${i + 1}: nombre`}
                  placeholder="Nombre (p. ej. Plata)"
                  {...form.register(`tiers.${i}.name`)}
                />
                <Input
                  aria-label={`Nivel ${i + 1}: gasto mínimo`}
                  inputMode="decimal"
                  placeholder="Gasto mínimo"
                  {...form.register(`tiers.${i}.minSpent`)}
                />
                <Input
                  aria-label={`Nivel ${i + 1}: % de puntos`}
                  inputMode="decimal"
                  placeholder="% de puntos"
                  {...form.register(`tiers.${i}.rate`)}
                />
                {(errors.tiers?.[i]?.minSpent || errors.tiers?.[i]?.rate) && (
                  <p
                    role="alert"
                    className="col-span-3 text-xs text-destructive"
                  >
                    {errors.tiers?.[i]?.minSpent?.message ??
                      errors.tiers?.[i]?.rate?.message}
                  </p>
                )}
              </div>
            ))}
          </fieldset>
          <FormField
            id="o-goal"
            label="Meta de ventas por día (opcional)"
            error={errors.dailyGoal?.message}
          >
            <Input
              id="o-goal"
              inputMode="decimal"
              {...form.register('dailyGoal')}
            />
          </FormField>
          <FormField
            id="o-goal-month"
            label="Meta de ventas por mes (opcional)"
            error={errors.monthlyGoal?.message}
          >
            <Input
              id="o-goal-month"
              inputMode="decimal"
              {...form.register('monthlyGoal')}
            />
          </FormField>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('taxIncluded')} />
          Los precios ya incluyen el impuesto
        </label>
        <FormField
          id="o-prefix"
          label="Prefijo de folios"
          error={errors.receiptPrefix?.message}
        >
          <Input
            id="o-prefix"
            className="max-w-40 uppercase"
            {...form.register('receiptPrefix')}
          />
        </FormField>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-base font-semibold">Inventario</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('allowNegativeStock')} />
          Permitir stock negativo (además exige el permiso individual del
          usuario)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('blockExpiredSales')} />
          No vender un artículo que tenga unidades vencidas (hay que darlas de
          baja antes)
        </label>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-base font-semibold">Avisos por WhatsApp</h2>
        <p className="text-sm text-muted-foreground">
          Se envían solo a clientes que aceptaron recibirlos. Los mensajes salen
          del número de WhatsApp vinculado en la pestaña WhatsApp.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('whatsappOrderUpdates')} />
          Avisar cuando un pedido a domicilio va en camino
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('whatsappDebtReminders')} />
          Permitir recordatorios de deuda
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('whatsappReceipts')} />
          Enviar la boleta por WhatsApp después de cada venta
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register('whatsappOwnerAlerts')} />
          Avisarme a mí si una caja cierra con diferencia, baja el stock o hay
          pagos a proveedores vencidos o por vencer; y mandarme cada noche el
          resumen del día
        </label>
        <FormField
          id="o-owner-phone"
          label="Mi WhatsApp para esos avisos"
          error={errors.whatsappOwnerPhone?.message}
        >
          <Input
            id="o-owner-phone"
            className="max-w-xs"
            inputMode="tel"
            placeholder="999 111 222"
            {...form.register('whatsappOwnerPhone')}
          />
        </FormField>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Catálogo público</h2>
        <p className="text-sm text-muted-foreground">
          Una página que cualquiera puede abrir con el enlace, sin iniciar
          sesión. Muestra nombre, descripción, categoría, precio e imagen de los
          productos; nunca costos, códigos ni cantidades. Déjalo vacío para
          mantenerlo apagado.
        </p>
        <FormField
          id="o-catalog"
          label="Dirección del catálogo"
          error={errors.catalogSlug?.message}
        >
          <Input
            id="o-catalog"
            className="max-w-xs lowercase"
            placeholder="mi-tienda"
            {...form.register('catalogSlug')}
          />
        </FormField>
        {initial.catalogSlug ? (
          <a
            href={`/catalogo/${initial.catalogSlug}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm underline"
          >
            Ver mi catálogo
          </a>
        ) : null}
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
  );
}
