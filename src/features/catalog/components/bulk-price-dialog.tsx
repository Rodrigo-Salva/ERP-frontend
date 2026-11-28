'use client';

import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { useCategories } from '@/lib/queries/reference';
import { changePrices, type PriceChange } from '../api';

export function BulkPriceDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Cambiar precios en bloque">
      {open ? <Body onClose={onClose} /> : null}
    </Dialog>
  );
}

function Body({ onClose }: { onClose: () => void }) {
  const { organizationId, money } = useOrganization();
  const categories = useCategories(organizationId);
  const idem = useIdempotency();
  const [percent, setPercent] = useState('');
  const [step, setStep] = useState('0.10');
  const [categoryId, setCategoryId] = useState('');
  const [preview, setPreview] = useState<PriceChange | null>(null);
  const body = {
    percent: percent.trim(),
    step,
    ...(categoryId ? { categoryId } : {}),
  };

  const look = useApiMutation({
    mutationFn: () => changePrices(organizationId, { ...body, preview: true }),
    onSuccess: setPreview,
  });
  const apply = useApiMutation({
    mutationFn: () => changePrices(organizationId, body, idem.keyFor(body)),
    invalidate: [['organizations', organizationId]],
    successMessage: (r: PriceChange) => `${r.count} precios actualizados`,
    onSuccess: () => {
      idem.renew();
      onClose();
    },
  });

  // Cambiar cualquier dato invalida la vista previa: se aplica solo lo que se vio.
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPreview(null);
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    look.mutate(undefined);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField id="bulk-percent" label="Porcentaje (+ sube, − baja)">
            <Input
              id="bulk-percent"
              inputMode="decimal"
              required
              placeholder="5"
              value={percent}
              onChange={(e) => edit(setPercent)(e.target.value)}
            />
          </FormField>
          <FormField id="bulk-category" label="Categoría">
            <Select
              id="bulk-category"
              value={categoryId}
              onChange={(e) => edit(setCategoryId)(e.target.value)}
            >
              <option value="">Todos los productos</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="bulk-step" label="Redondear a">
            <Select
              id="bulk-step"
              value={step}
              onChange={(e) => edit(setStep)(e.target.value)}
            >
              <option value="0.01">0.01</option>
              <option value="0.10">0.10</option>
              <option value="0.50">0.50</option>
              <option value="1">1</option>
            </Select>
          </FormField>
        </div>
        <Button type="submit" variant="outline" disabled={look.isPending}>
          Ver cambios
        </Button>
      </form>
      {preview ? (
        <>
          <p role="status" className="text-sm">
            Cambiarán {preview.count} artículos, con sus presentaciones y
            precios por mayor. Muestra:
          </p>
          <Table>
            <THead>
              <TR>
                <TH>Artículo</TH>
                <TH numeric>Antes</TH>
                <TH numeric>Después</TH>
              </TR>
            </THead>
            <tbody>
              {preview.samples.map((s) => (
                <TR key={s.sku}>
                  <TD>{s.name}</TD>
                  <TD numeric>{money(s.before)}</TD>
                  <TD numeric>{money(s.after)}</TD>
                </TR>
              ))}
            </tbody>
          </Table>
          <div className="flex justify-end">
            <Button
              disabled={apply.isPending || preview.count === 0}
              onClick={() => apply.mutate(undefined)}
            >
              Aplicar a {preview.count}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
