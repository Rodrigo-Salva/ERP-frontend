'use client';

import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys, useOpenCashSessions } from '@/lib/queries/cash';
import { useBranches, useExpenseCategories } from '@/lib/queries/reference';
import {
  archiveRecurring,
  createRecurring,
  fetchRecurring,
  registerRecurring,
  type RecurringExpense,
} from '../api';

const recurringKey = (o: string) =>
  ['organizations', o, 'recurring-expenses'] as const;

/** Gastos de todos los meses: se anotan una vez y se registran con un clic. */
export function RecurringExpenses() {
  const { organizationId, money } = useOrganization();
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<RecurringExpense | null>(null);
  const query = useQuery({
    queryKey: recurringKey(organizationId),
    queryFn: ({ signal }) => fetchRecurring(organizationId, signal),
  });
  const remove = useApiMutation({
    mutationFn: (item: RecurringExpense) =>
      archiveRecurring(organizationId, item.id),
    invalidate: [recurringKey(organizationId)],
    successMessage: 'Gasto fijo quitado',
  });
  const items = query.data?.items ?? [];

  return (
    <section
      aria-label="Gastos fijos"
      className="mb-5 space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Gastos fijos de cada mes</h2>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          Agregar gasto fijo
        </Button>
      </div>
      {query.error ? (
        <p role="alert" className="text-sm text-danger">
          {query.error.message}
        </p>
      ) : items.length ? (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-2 py-2 text-sm"
            >
              <span className="mr-auto">
                <span className="font-medium">{item.description}</span>
                <span className="block text-xs text-muted-foreground">
                  Día {item.dayOfMonth} · {money(item.amount)}
                </span>
              </span>
              {item.paidThisMonth ? (
                <Badge tone="success">Registrado este mes</Badge>
              ) : (
                <Button size="sm" onClick={() => setPaying(item)}>
                  Registrar
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={remove.isPending}
                aria-label={`Quitar ${item.description}`}
                onClick={() => remove.mutate(item)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Anota aquí el alquiler, la luz o los sueldos para no olvidarlos.
        </p>
      )}
      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title="Nuevo gasto fijo"
      >
        {adding ? <AddForm onDone={() => setAdding(false)} /> : null}
      </Dialog>
      <Dialog
        open={paying !== null}
        onClose={() => setPaying(null)}
        title="Registrar gasto del mes"
      >
        {paying ? (
          <PayForm
            key={paying.id}
            item={paying}
            onDone={() => setPaying(null)}
          />
        ) : null}
      </Dialog>
    </section>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const { organizationId } = useOrganization();
  const branches = useBranches(organizationId);
  const categories = useExpenseCategories(organizationId);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [chosenBranch, setBranch] = useState('');
  const [chosenCategory, setCategory] = useState('');
  const branchId = chosenBranch || branches.data?.[0]?.id || '';
  const categoryId = chosenCategory || categories.data?.[0]?.id || '';
  const dayOfMonth = Number(day);
  const valid =
    description.trim().length >= 3 &&
    /^(0|[1-9]\d*)(\.\d{1,4})?$/.test(amount.trim()) &&
    /[1-9]/.test(amount) &&
    Number.isInteger(dayOfMonth) &&
    dayOfMonth >= 1 &&
    dayOfMonth <= 31 &&
    branchId !== '' &&
    categoryId !== '';

  const mutation = useApiMutation({
    mutationFn: () =>
      createRecurring(organizationId, {
        branchId,
        categoryId,
        description: description.trim(),
        amount: amount.trim(),
        dayOfMonth,
      }),
    invalidate: [recurringKey(organizationId)],
    successMessage: 'Gasto fijo agregado',
    onSuccess: onDone,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid) mutation.mutate(undefined);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <FormField id="fixed-description" label="Concepto">
        <Input
          id="fixed-description"
          placeholder="Alquiler del local"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="fixed-amount" label="Importe mensual">
          <Input
            id="fixed-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FormField>
        <FormField id="fixed-day" label="Día del mes en que se paga">
          <Input
            id="fixed-day"
            inputMode="numeric"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </FormField>
        <FormField id="fixed-category" label="Categoría">
          <Select
            id="fixed-category"
            value={categoryId}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="fixed-branch" label="Sucursal">
          <Select
            id="fixed-branch"
            value={branchId}
            onChange={(e) => setBranch(e.target.value)}
          >
            {branches.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={!valid || mutation.isPending}>
          Guardar gasto fijo
        </Button>
      </div>
    </form>
  );
}

function PayForm({
  item,
  onDone,
}: {
  item: RecurringExpense;
  onDone: () => void;
}) {
  const { organizationId, money, dateTime, can } = useOrganization();
  const sessions = useOpenCashSessions(organizationId);
  const idem = useIdempotency();
  // '' = no sale de ninguna caja.
  const [source, setSource] = useState('');
  const options = can('cash.adjust')
    ? (sessions.data?.filter((s) => s.branchId === item.branchId) ?? [])
    : [];
  const mutation = useApiMutation({
    mutationFn: () => {
      const body = source ? { cashSessionId: source } : {};
      return registerRecurring(
        organizationId,
        item.id,
        body,
        idem.keyFor({ id: item.id, ...body }),
      );
    },
    invalidate: [
      recurringKey(organizationId),
      ['organizations', organizationId, 'expenses'],
      cashKeys.all(organizationId),
    ],
    successMessage: 'Gasto registrado',
    onSuccess: () => {
      idem.renew();
      onDone();
    },
  });

  return (
    <div className="space-y-3">
      <p className="text-sm">
        Se registrará <strong>{item.description}</strong> por{' '}
        {money(item.amount)} con fecha de hoy.
      </p>
      <FormField id="fixed-source" label="De dónde sale">
        <Select
          id="fixed-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="">Fuera de la caja (banco u otro)</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              Caja abierta el {dateTime(s.createdAt)}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="flex justify-end">
        <Button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(undefined)}
        >
          Confirmar gasto
        </Button>
      </div>
    </div>
  );
}
