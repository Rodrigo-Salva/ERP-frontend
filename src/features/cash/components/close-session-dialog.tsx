'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  addDecimal,
  multiplyDecimal,
  roundDecimal,
  subtractDecimal,
} from '@/lib/decimal';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys, type CashSession } from '@/lib/queries/cash';
import { money } from '@/lib/schemas/common';
import { closeSession } from '../api';

const schema = z.object({ counted: money });

/** Billetes y monedas que circulan, según la moneda de la tienda. */
const DENOMINATIONS: Record<string, string[]> = {
  PEN: ['200', '100', '50', '20', '10', '5', '2', '1', '0.5', '0.2', '0.1'],
  USD: ['100', '50', '20', '10', '5', '1', '0.25', '0.1', '0.05', '0.01'],
};
const GENERIC = ['100', '50', '20', '10', '5', '2', '1', '0.5'];
type Values = z.infer<typeof schema>;

export function CloseSessionDialog({
  session,
  expected,
  onClose,
}: {
  session: CashSession | null;
  /** Efectivo esperado calculado por el servidor. */
  expected?: string;
  onClose: () => void;
}) {
  const { organizationId, currency, money: formatMoney } = useOrganization();
  const [byCoins, setByCoins] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const values = DENOMINATIONS[currency] ?? GENERIC;
  const whole = (text: string) => (/^\d{1,6}$/.test(text) ? Number(text) : 0);
  const total = values.reduce(
    (sum, value) =>
      addDecimal(
        sum,
        multiplyDecimal(value, String(whole(counts[value] ?? ''))),
      ),
    '0',
  );
  const idem = useIdempotency();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { counted: '' },
  });
  const typed = useWatch({ control: form.control, name: 'counted' });
  const counted = byCoins ? roundDecimal(total, 2) : typed;
  const preview =
    expected && /^\d+(\.\d+)?$/.test(counted)
      ? subtractDecimal(counted, expected)
      : null;

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const body = byCoins
        ? {
            counted: roundDecimal(total, 2),
            denominations: Object.fromEntries(
              values
                .filter((value) => whole(counts[value] ?? '') > 0)
                .map((value) => [value, whole(counts[value] ?? '')]),
            ),
          }
        : { counted: raw.counted };
      return closeSession(organizationId, session!.id, body, idem.keyFor(body));
    },
    invalidate: [cashKeys.all(organizationId)],
    successMessage: (closed: CashSession) =>
      `Caja cerrada. Diferencia: ${formatMoney(closed.difference ?? '0')}`,
    onSuccess: () => {
      idem.renew();
      form.reset();
      setCounts({});
      setByCoins(false);
      onClose();
    },
  });

  return (
    <FormDialog
      open={session !== null}
      onClose={onClose}
      title="Cerrar caja"
      description="Cuenta el efectivo en caja. El cierre no se puede modificar después."
      submitLabel="Cerrar caja"
      pending={mutation.isPending}
      onSubmit={(event) => {
        // Contando por billetes no hay un importe escrito que validar.
        if (byCoins) {
          event.preventDefault();
          mutation.mutate({ counted: '0' });
        } else void form.handleSubmit((raw) => mutation.mutate(raw))(event);
      }}
    >
      {expected ? (
        <p className="text-sm">
          Efectivo esperado: <strong>{formatMoney(expected)}</strong>
        </p>
      ) : null}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={byCoins}
          onChange={(e) => setByCoins(e.target.checked)}
        />
        Contar por billetes y monedas
      </label>
      {byCoins ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {values.map((value) => (
              <label key={value} className="space-y-1 text-xs">
                {formatMoney(value)}
                <Input
                  inputMode="numeric"
                  aria-label={`Cantidad de ${formatMoney(value)}`}
                  value={counts[value] ?? ''}
                  onChange={(e) =>
                    setCounts({ ...counts, [value]: e.target.value })
                  }
                  className="text-right"
                />
              </label>
            ))}
          </div>
          <p className="text-sm">
            Total contado: <strong>{formatMoney(counted)}</strong>
          </p>
        </div>
      ) : (
        <FormField
          id="counted"
          label="Efectivo contado"
          error={form.formState.errors.counted?.message}
        >
          <Input
            id="counted"
            inputMode="decimal"
            autoFocus
            {...form.register('counted')}
          />
        </FormField>
      )}
      {preview !== null ? (
        <p className="text-sm" aria-live="polite">
          Diferencia:{' '}
          <Badge
            tone={
              preview === '0' || /^-?0(\.0+)?$/.test(preview)
                ? 'success'
                : 'warning'
            }
          >
            {formatMoney(preview)}
          </Badge>
        </p>
      ) : null}
    </FormDialog>
  );
}
