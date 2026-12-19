'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge, type BadgeTone } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { createPaymentPlan, customersPrefix, fetchPaymentPlan } from '../api';

const STATUS: Record<string, [string, BadgeTone]> = {
  PAID: ['Pagada', 'success'],
  PENDING: ['Pendiente', 'neutral'],
  OVERDUE: ['Vencida', 'danger'],
};

/** Divide el total en cuotas iguales cada 30 días (la última lleva los centavos sobrantes). */
export function splitInstallments(
  balance: string,
  count: number,
  firstDay: string,
): Array<{ dueOn: string; amount: string }> {
  const cents = Math.floor(Number(balance) * 100);
  const each = Math.floor(cents / count);
  const first = new Date(`${firstDay}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => {
    const due = new Date(first.getTime() + i * 30 * 86_400_000);
    const value = i === count - 1 ? cents - each * (count - 1) : each;
    return {
      dueOn: due.toISOString().slice(0, 10),
      amount: (value / 100).toFixed(2),
    };
  });
}

/** Calendario de cuotas de la deuda del cliente. */
export function PaymentPlanSection({
  customerId,
  balance,
}: {
  customerId: string;
  balance: string;
}) {
  const { organizationId, money, isManager } = useOrganization();
  const [count, setCount] = useState('3');
  const [first, setFirst] = useState('');
  const [creating, setCreating] = useState(false);
  const query = useQuery({
    queryKey: [...customersPrefix(organizationId), 'plan', customerId],
    queryFn: ({ signal }) =>
      fetchPaymentPlan(organizationId, customerId, signal),
  });
  const create = useApiMutation({
    mutationFn: () =>
      createPaymentPlan(
        organizationId,
        customerId,
        splitInstallments(balance, Number(count), first),
      ),
    invalidate: [customersPrefix(organizationId)],
    successMessage: 'Calendario de cuotas guardado',
    onSuccess: () => setCreating(false),
  });
  const owes = Number(balance) > 0;
  const plan = query.data?.plan;
  if (!plan && !(owes && isManager)) return null;
  const valid = /^[2-9]$|^[1-3]\d$|^36$/.test(count) && first.length === 10;

  return (
    <section className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Plan de cuotas</h3>
        {owes && isManager ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCreating((v) => !v)}
          >
            {creating ? 'Cerrar' : plan ? 'Rehacer plan' : 'Crear plan'}
          </Button>
        ) : null}
      </div>
      {plan ? (
        <ul className="space-y-1 text-sm">
          {plan.installments.map((i) => {
            const [label, tone] = STATUS[i.status]!;
            return (
              <li
                key={i.dueOn}
                className="flex items-center justify-between gap-2"
              >
                <span>
                  {i.dueOn} · {money(i.amount)}
                </span>
                <Badge tone={tone}>{label}</Badge>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Aún no hay un plan de cuotas.
        </p>
      )}
      {creating ? (
        <div className="flex flex-wrap items-end gap-3">
          <FormField id="pp-count" label="N.º de cuotas (2 a 36)">
            <Input
              id="pp-count"
              inputMode="numeric"
              className="w-24"
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </FormField>
          <FormField id="pp-first" label="Primera cuota">
            <Input
              id="pp-first"
              type="date"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
            />
          </FormField>
          <Button
            onClick={() => create.mutate()}
            disabled={!valid || create.isPending}
          >
            Guardar plan
          </Button>
          <p className="basis-full text-xs text-muted-foreground">
            Divide lo que debe ({money(balance)}) en cuotas iguales cada 30
            días. Los abonos cubren las cuotas en orden.
          </p>
        </div>
      ) : null}
    </section>
  );
}
