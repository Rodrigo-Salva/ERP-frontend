'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';
import { LoadingBlock } from '@/components/ui/data/query-state';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { ApiError } from '@/lib/api/errors';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  addDecimal,
  compareDecimal,
  isDecimal,
  negateDecimal,
  subtractDecimal,
} from '@/lib/decimal';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { cashKeys } from '@/lib/queries/cash';
import { usePaymentMethods } from '@/lib/queries/reference';
import {
  confirmSale,
  fetchRewards,
  lookupGiftCard,
  variantSearchKey,
} from '../api';
import type { Layaway } from '../api';
import { taxBreakdown, taxLabel, type Sale } from '../types';

interface PaymentRow {
  methodId: string;
  amount: string;
  reference?: string;
}

interface CheckoutDialogProps {
  /** Borrador creado por el servidor, con los totales oficiales. */
  draft: Sale | null;
  /** Separado que se entrega: su adelanto ya está pagado. */
  layaway?: Layaway | null;
  onClose: () => void;
  onPaid: (sale: Sale) => void;
  /** El total dejó de coincidir con el servidor: hay que preparar el cobro de nuevo. */
  onTotalChanged: () => void;
}

export function CheckoutDialog({
  draft,
  layaway,
  onClose,
  onPaid,
  onTotalChanged,
}: CheckoutDialogProps) {
  return (
    <Dialog
      open={draft !== null}
      onClose={onClose}
      title="Cobrar venta"
      className="w-[min(92vw,34rem)]"
      confirmOnClose
    >
      {(requestClose) =>
        draft ? (
          <CheckoutBody
            key={draft.id}
            draft={draft}
            layaway={layaway ?? null}
            onCancel={requestClose}
            onPaid={onPaid}
            onTotalChanged={onTotalChanged}
          />
        ) : null
      }
    </Dialog>
  );
}

function CheckoutBody({
  draft,
  layaway,
  onCancel,
  onPaid,
  onTotalChanged,
}: {
  draft: Sale;
  layaway: Layaway | null;
  onCancel: () => void;
  onPaid: (sale: Sale) => void;
  onTotalChanged: () => void;
}) {
  const { organizationId, money } = useOrganization();
  const methods = usePaymentMethods(organizationId);
  const idem = useIdempotency();
  const active = methods.data?.filter((m) => !m.archivedAt) ?? [];
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [credit, setCredit] = useState(false);
  const [rewardsText, setRewardsText] = useState('');
  const [tipText, setTipText] = useState('');
  const [giftCode, setGiftCode] = useState('');
  const [giftCard, setGiftCard] = useState<{
    code: string;
    balance: string;
  } | null>(null);
  const customerId = draft.customerId;
  const rewards = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'customers',
      'rewards',
      customerId,
    ],
    queryFn: ({ signal }) => fetchRewards(organizationId, customerId!, signal),
    enabled: customerId !== null,
  });
  const balance = rewards.data?.rewards.balance ?? '0';
  // Lo que se paga con puntos; nunca más que el saldo ni que el total.
  const points =
    isDecimal(rewardsText) &&
    compareDecimal(rewardsText, balance) <= 0 &&
    compareDecimal(rewardsText, draft.total) <= 0
      ? rewardsText
      : '0';
  const pointsInvalid =
    rewardsText !== '' &&
    !(
      isDecimal(rewardsText) &&
      compareDecimal(rewardsText, balance) <= 0 &&
      compareDecimal(rewardsText, draft.total) <= 0
    );
  // El adelanto del separado ya entró a la caja: solo se cobra lo que falta.
  const advance = layaway?.deposited ?? '0';
  // La propina se suma a lo que paga el cliente, pero no es parte de la venta.
  const tipInvalid = tipText !== '' && !isDecimal(tipText);
  const tip = isDecimal(tipText) ? tipText : '0';
  // La tarjeta de regalo cubre lo que pueda de lo que falta, sin pasar de su saldo.
  const afterPoints = subtractDecimal(
    subtractDecimal(draft.total, points),
    advance,
  );
  const gift =
    giftCard && compareDecimal(afterPoints, '0') > 0
      ? compareDecimal(giftCard.balance, afterPoints) < 0
        ? giftCard.balance
        : afterPoints
      : '0';
  const toPay = addDecimal(subtractDecimal(afterPoints, gift), tip);

  // Primera fila por defecto: efectivo (o el primer método) por el total exacto.
  const effective: PaymentRow[] =
    rows.length > 0 || active.length === 0 || compareDecimal(toPay, '0') <= 0
      ? rows
      : [
          {
            methodId: (active.find((m) => m.isCash) ?? active[0]!).id,
            amount: toPay,
          },
        ];

  // Al fiado, una fila vacía o en cero significa que no paga nada por ese medio.
  const paying = credit
    ? effective.filter((r) => /[^0.]/.test(r.amount))
    : effective;
  const valid = paying.every(
    (r) =>
      r.methodId && isDecimal(r.amount) && compareDecimal(r.amount, '0') > 0,
  );
  const tendered = effective.reduce(
    (sum, r) => (isDecimal(r.amount) ? addDecimal(sum, r.amount) : sum),
    '0',
  );
  const diff = subtractDecimal(
    addDecimal(addDecimal(addDecimal(tendered, points), gift), advance),
    addDecimal(draft.total, tip),
  ); // >=0 sobra (cambio), <0 falta
  const onCredit = credit && compareDecimal(diff, '0') < 0;
  const enough = onCredit || compareDecimal(diff, '0') >= 0;
  // La propina no se fía: tiene que salir de lo que se paga ahora.
  const tipCovered =
    compareDecimal(tip, '0') <= 0 ||
    compareDecimal(
      addDecimal(addDecimal(addDecimal(tendered, points), gift), advance),
      tip,
    ) >= 0;
  const methodOf = (id: string) => active.find((m) => m.id === id);
  // Un método con número de operación obligatorio no se puede cobrar sin escribirlo.
  const referenceMissing = paying.some(
    (r) => methodOf(r.methodId)?.requiresReference && !r.reference?.trim(),
  );
  const cashTendered = effective
    .filter((r) => methodOf(r.methodId)?.isCash && isDecimal(r.amount))
    .reduce((sum, r) => addDecimal(sum, r.amount), '0');
  // El cambio solo puede salir del efectivo recibido.
  const changeOk =
    compareDecimal(diff, '0') <= 0 || compareDecimal(diff, cashTendered) <= 0;

  function update(index: number, patch: Partial<PaymentRow>) {
    setRows(
      effective.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  const mutation = useApiMutation({
    mutationFn: () => {
      const payments = paying.map((r) => ({
        methodId: r.methodId,
        amount: r.amount,
        ...(r.reference?.trim() ? { reference: r.reference.trim() } : {}),
      }));
      return confirmSale(
        organizationId,
        draft.id,
        payments,
        draft.total,
        idem.keyFor({
          id: draft.id,
          payments,
          onCredit,
          points,
          layaway: layaway?.id,
          tip,
          gift: giftCard ? `${giftCard.code}:${gift}` : '',
        }),
        onCredit,
        compareDecimal(points, '0') > 0 ? points : undefined,
        layaway?.id,
        compareDecimal(tip, '0') > 0 ? tip : undefined,
        giftCard && compareDecimal(gift, '0') > 0
          ? { code: giftCard.code, amount: gift }
          : undefined,
      );
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'SALE_TOTAL_CHANGED')
        onTotalChanged();
    },
    invalidate: [
      ['organizations', organizationId, 'sales'],
      ['organizations', organizationId, 'inventory'],
      ['organizations', organizationId, 'dashboard'],
      variantSearchKey(organizationId), // las existencias mostradas cambiaron
      cashKeys.all(organizationId),
      ['organizations', organizationId, 'customers'],
    ],
    onSuccess: (sale) => {
      idem.renew();
      onPaid(sale);
    },
  });

  const lookup = useApiMutation({
    mutationFn: async () => {
      const card = await lookupGiftCard(organizationId, giftCode.trim());
      if (card.expired) throw new Error('La tarjeta de regalo está vencida');
      if (compareDecimal(card.balance, '0') <= 0)
        throw new Error('La tarjeta no tiene saldo');
      return card;
    },
    onSuccess: (card) => {
      setGiftCard({ code: card.code, balance: card.balance });
      setRows([]);
    },
  });

  // Sin los métodos de pago no hay nada que cobrar todavía.
  if (methods.isPending)
    return <LoadingBlock label="Cargando métodos de pago" />;

  const unused = active.filter(
    (m) => !effective.some((r) => r.methodId === m.id),
  );

  return (
    <div className="space-y-4">
      <dl className="space-y-1 rounded-md bg-muted p-3 text-sm">
        <Line label="Subtotal" value={money(draft.gross)} />
        {compareDecimal(draft.discount, '0') > 0 ? (
          <Line label="Descuento" value={`-${money(draft.discount)}`} />
        ) : null}
        <Line label={taxLabel(draft)} value={money(draft.tax)} />
        {taxBreakdown(draft).map((part) => (
          <Line
            key={part.rate}
            label={`Impuesto al ${part.rate}%`}
            value={money(part.tax)}
          />
        ))}
        <Line label="Total a cobrar" value={money(draft.total)} strong />
        {layaway && compareDecimal(advance, '0') > 0 ? (
          <Line label="Adelanto del separado" value={`-${money(advance)}`} />
        ) : null}
      </dl>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Pagos</legend>
        {effective.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <Select
              aria-label="Método de pago"
              value={row.methodId}
              onChange={(e) => update(index, { methodId: e.target.value })}
            >
              {active
                .filter((m) => m.id === row.methodId || unused.includes(m))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </Select>
            {methodOf(row.methodId)?.requiresReference ? (
              <Input
                aria-label="Número de operación"
                placeholder="N.º de operación"
                value={row.reference ?? ''}
                onChange={(e) => update(index, { reference: e.target.value })}
                className="w-40"
              />
            ) : null}
            <Input
              aria-label="Importe"
              inputMode="decimal"
              value={row.amount}
              onChange={(e) => update(index, { amount: e.target.value })}
              className="w-32 text-right"
            />
            {effective.length > 1 ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Quitar pago"
                onClick={() => setRows(effective.filter((_, i) => i !== index))}
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            ) : null}
          </div>
        ))}
        {unused.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setRows([...effective, { methodId: unused[0]!.id, amount: '' }])
            }
          >
            <Plus aria-hidden className="size-4" /> Agregar método
          </Button>
        ) : null}
      </fieldset>

      <div className="space-y-1">
        {giftCard ? (
          <div className="flex items-center gap-2 text-sm">
            <span>
              Tarjeta {giftCard.code}: usa {money(gift)} (saldo{' '}
              {money(giftCard.balance)})
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setGiftCard(null);
                setGiftCode('');
                setRows([]);
              }}
            >
              Quitar tarjeta
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              Tarjeta de regalo
              <Input
                aria-label="Código de tarjeta de regalo"
                value={giftCode}
                onChange={(e) => setGiftCode(e.target.value)}
                className="w-40"
                placeholder="GC-XXXX-XXXX"
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              disabled={giftCode.trim().length < 4 || lookup.isPending}
              onClick={() => lookup.mutate()}
            >
              Aplicar tarjeta
            </Button>
          </div>
        )}
      </div>

      {customerId && compareDecimal(balance, '0') > 0 ? (
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-sm">
            Usar puntos (tiene {money(balance)})
            <Input
              aria-label="Puntos a usar"
              inputMode="decimal"
              value={rewardsText}
              aria-invalid={pointsInvalid}
              onChange={(e) => {
                setRewardsText(e.target.value);
                // La fila de pago se recalcula sola, salvo que el cajero la haya cambiado.
                setRows([]);
              }}
              className="w-28 text-right"
            />
          </label>
          {pointsInvalid ? (
            <p role="alert" className="text-xs text-danger">
              No puede pasar del saldo ni del total.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm">
          Propina (opcional)
          <Input
            aria-label="Propina"
            inputMode="decimal"
            value={tipText}
            aria-invalid={tipInvalid}
            onChange={(e) => {
              setTipText(e.target.value);
              setRows([]);
            }}
            className="w-28 text-right"
          />
        </label>
        {tipInvalid || !tipCovered ? (
          <p role="alert" className="text-xs text-danger">
            {tipInvalid
              ? 'Escribe un importe válido.'
              : 'La propina se paga en el momento, no se puede fiar.'}
          </p>
        ) : null}
      </div>

      {draft.customerId ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={credit}
            onChange={(e) => {
              setCredit(e.target.checked);
              // Se empieza sin pago: el cajero anota solo lo que reciba ahora.
              setRows(
                e.target.checked && effective[0]
                  ? [{ ...effective[0], amount: '0' }]
                  : [],
              );
            }}
          />
          Dejar el saldo al fiado
        </label>
      ) : null}

      <p className="text-sm" aria-live="polite">
        {!valid
          ? 'Revisa los importes de pago.'
          : !enough
            ? `Faltan ${money(negateDecimal(diff))}`
            : onCredit
              ? `Quedará al fiado: ${money(negateDecimal(diff))}`
              : !changeOk
                ? 'El excedente solo puede devolverse si se recibió en efectivo.'
                : compareDecimal(diff, '0') > 0
                  ? `Cambio a entregar: ${money(diff)}`
                  : 'Pago exacto.'}
      </p>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={onCancel}
          disabled={mutation.isPending}
        >
          Cancelar
        </Button>
        <Button
          onClick={() => mutation.mutate()}
          disabled={
            mutation.isPending ||
            !valid ||
            !enough ||
            !changeOk ||
            pointsInvalid ||
            tipInvalid ||
            !tipCovered ||
            referenceMissing
          }
        >
          {mutation.isPending ? 'Confirmando…' : 'Confirmar venta'}
        </Button>
      </div>
    </div>
  );
}

function Line({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${strong ? 'text-base font-semibold' : ''}`}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
