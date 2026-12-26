'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/forms/input';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { compareDecimal, isDecimal } from '@/lib/decimal';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys } from '@/lib/queries/cash';
import { usePaymentMethods } from '@/lib/queries/reference';
import { lookupGiftCard, type GiftCard } from '../api';

interface Props {
  open: boolean;
  onClose: () => void;
  cashSessionId: string;
}

export function GiftCardsDialog(props: Props) {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title="Tarjetas de regalo"
      description="Vende una tarjeta con saldo o consulta el saldo de una que ya existe."
      className="w-[min(94vw,40rem)]"
    >
      {props.open ? <Body cashSessionId={props.cashSessionId} /> : null}
    </Dialog>
  );
}

function Body({ cashSessionId }: { cashSessionId: string }) {
  const { organizationId, money } = useOrganization();
  const methods = usePaymentMethods(organizationId);
  const idem = useIdempotency();
  const usable = (methods.data ?? []).filter(
    (m) => !m.archivedAt && !['REWARDS', 'DEPOSIT', 'GIFT'].includes(m.code),
  );
  const [amountText, setAmountText] = useState('');
  const [methodId, setMethodId] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [issued, setIssued] = useState<GiftCard | null>(null);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<GiftCard | null>(null);

  const chosen =
    usable.find((m) => m.id === methodId) ??
    usable.find((m) => m.isCash) ??
    usable[0];
  const amountOk = isDecimal(amountText) && compareDecimal(amountText, '0') > 0;

  const issue = useApiMutation({
    mutationFn: () =>
      api.post<GiftCard>(`/organizations/${organizationId}/gift-cards`, {
        body: {
          amount: amountText,
          methodId: chosen!.id,
          ...(chosen!.isCash ? { cashSessionId } : {}),
          ...(expiresAt ? { expiresAt } : {}),
        },
        idempotencyKey: idem.keyFor({
          amountText,
          method: chosen?.id,
          expiresAt,
        }),
      }),
    invalidate: [cashKeys.all(organizationId)],
    successMessage: 'Tarjeta vendida',
    onSuccess: (card) => {
      idem.renew();
      setIssued(card);
      setAmountText('');
    },
  });
  const lookup = useApiMutation({
    mutationFn: () => lookupGiftCard(organizationId, code.trim()),
    onSuccess: setFound,
  });

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Vender una tarjeta</h3>
        <label className="block space-y-1.5 text-sm font-medium">
          Monto de la tarjeta
          <Input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
        </label>
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium">Cómo paga el cliente</legend>
          {usable.map((m) => (
            <label key={m.id} className="flex items-center gap-2">
              <input
                type="radio"
                name="gift-method"
                checked={chosen?.id === m.id}
                onChange={() => setMethodId(m.id)}
              />
              {m.name}
            </label>
          ))}
        </fieldset>
        <label className="block space-y-1.5 text-sm font-medium">
          Vence (opcional)
          <Input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
        </label>
        <Button
          disabled={!amountOk || !chosen || issue.isPending}
          onClick={() => issue.mutate()}
        >
          {issue.isPending ? 'Vendiendo…' : 'Vender tarjeta'}
        </Button>
        {issued ? (
          <p
            role="status"
            className="rounded-md bg-muted p-3 text-sm"
            aria-label="Tarjeta vendida"
          >
            Código de la tarjeta:{' '}
            <strong className="font-mono text-base">{issued.code}</strong> ·
            saldo {money(issued.balance)}
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Consultar saldo</h3>
        <div className="flex items-end gap-2">
          <label className="flex-1 space-y-1.5 text-sm font-medium">
            Código
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GC-XXXX-XXXX"
            />
          </label>
          <Button
            variant="outline"
            disabled={code.trim().length < 4 || lookup.isPending}
            onClick={() => lookup.mutate()}
          >
            Consultar
          </Button>
        </div>
        {found ? (
          <p className="text-sm">
            {found.code}: saldo <strong>{money(found.balance)}</strong> de{' '}
            {money(found.initialAmount)}
            {found.expiresAt ? ` · vence ${found.expiresAt}` : ''}
            {found.expired ? ' · VENCIDA' : ''}
          </p>
        ) : null}
      </section>
    </div>
  );
}
