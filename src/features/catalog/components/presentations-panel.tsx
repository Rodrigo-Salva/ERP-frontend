'use client';

import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { formatQuantity } from '@/lib/money';
import { savePresentation, variantsKey } from '../api';
import type { Variant } from '../types';

const EMPTY = { name: '', factor: '', price: '', barcode: '' };

/** Cajas, paquetes o rollos: otra forma de vender la variante, con el mismo stock. */
export function PresentationsPanel({
  variant,
  onClose,
}: {
  variant: Variant;
  onClose: () => void;
}) {
  const { organizationId, money, locale } = useOrganization();
  const [values, setValues] = useState(EMPTY);
  const list = variant.presentations ?? [];

  const mutation = useApiMutation({
    mutationFn: ({ id, body }: { id?: string; body: object }) =>
      savePresentation(organizationId, variant.productId, variant.id, body, id),
    invalidate: [
      variantsKey(organizationId, variant.productId),
      ['organizations', organizationId, 'variant-search'],
    ],
    successMessage: 'Presentación guardada',
    onSuccess: (_, { id }) => {
      if (!id) setValues(EMPTY);
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate({
      body: {
        name: values.name.trim(),
        factor: values.factor.trim(),
        price: values.price.trim(),
        barcode: values.barcode.trim() || null,
      },
    });
  }

  const field = (key: keyof typeof EMPTY, label: string) => (
    <FormField id={`pr-${key}`} label={label}>
      <Input
        id={`pr-${key}`}
        value={values[key]}
        required={key !== 'barcode'}
        inputMode={key === 'factor' || key === 'price' ? 'decimal' : undefined}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })}
      />
    </FormField>
  );

  return (
    <section
      aria-label="Presentaciones"
      className="space-y-3 rounded-md border border-border p-4"
    >
      <h3 className="text-sm font-semibold">
        Presentaciones de {variant.name} ({variant.sku})
      </h3>
      {list.length ? (
        <ul className="divide-y divide-border text-sm">
          {list.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="mr-auto">
                <span className="font-medium">{p.name}</span> ·{' '}
                {formatQuantity(p.factor, locale)} unidades · {money(p.price)}
                {p.barcode ? ` · ${p.barcode}` : ''}{' '}
                {p.archivedAt ? <Badge>Archivada</Badge> : null}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={mutation.isPending}
                onClick={() =>
                  mutation.mutate({
                    id: p.id,
                    body: { archived: !p.archivedAt },
                  })
                }
              >
                {p.archivedAt ? 'Restaurar' : 'Archivar'}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Se vende solo por unidad.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {field('name', 'Nombre (p. ej. Caja x12)')}
          {field('factor', 'Unidades que contiene')}
          {field('price', 'Precio de la presentación')}
          {field('barcode', 'Código de barras (opcional)')}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            Agregar presentación
          </Button>
        </div>
      </form>
    </section>
  );
}
