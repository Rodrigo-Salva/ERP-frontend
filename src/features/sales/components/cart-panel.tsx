'use client';

import { useQuery } from '@tanstack/react-query';
import { ShoppingBag, Trash2 } from 'lucide-react';
import { useState, type Dispatch } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/forms/input';
import { divideDecimal } from '@/lib/decimal';
import { formatQuantity } from '@/lib/money';
import { fetchCombos } from '../api';
import {
  effectivePrice,
  estimateSubtotal,
  exceedsStock,
  isCartValid,
  isFixedDiscountValid,
  isLineValid,
  isRate,
  lineKey,
  type CartAction,
  type CartLine,
} from '../cart';

interface CartPanelProps {
  cart: CartLine[];
  dispatch: Dispatch<CartAction>;
  onCheckout: () => void;
  busy: boolean;
  onHold: () => void;
  onQuote: () => void;
  /** Descuento de monto fijo sobre toda la venta (texto del campo). */
  fixedDiscount: string;
  onFixedDiscount: (value: string) => void;
}

export function CartPanel({
  cart,
  dispatch,
  onCheckout,
  busy,
  onHold,
  onQuote,
  fixedDiscount,
  onFixedDiscount,
}: CartPanelProps) {
  const { organizationId, money, locale, currency } = useOrganization();
  const [allRate, setAllRate] = useState('');
  const combos = useQuery({
    queryKey: ['organizations', organizationId, 'combos'],
    queryFn: ({ signal }) => fetchCombos(organizationId, signal),
    staleTime: 60_000,
  });

  if (cart.length === 0)
    return (
      <div className="grid min-h-72 place-items-center rounded-xl bg-muted/30 p-8 text-center">
        <div>
          <span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-card text-primary shadow-xs">
            <ShoppingBag aria-hidden className="size-7" />
          </span>
          <p className="font-medium">El carrito está vacío</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Busca o escanea un artículo para empezar.
          </p>
        </div>
      </div>
    );

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {cart.map((line) => {
          const valid = isLineValid(line);
          return (
            <li
              key={lineKey(line)}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_2.5rem] sm:items-end"
            >
              <div className="col-span-3 min-w-0 sm:col-span-1 sm:self-center">
                <p className="font-medium break-words">{line.name}</p>
                <p className="text-xs text-muted-foreground">
                  {line.sku} · {money(effectivePrice(line))} c/u
                  {effectivePrice(line) !== line.price ? ' (por mayor)' : ''}
                </p>
                {line.promoQty && line.promoPrice ? (
                  <p className="text-xs font-medium text-primary">
                    Promo: {formatQuantity(line.promoQty, locale)} por{' '}
                    {money(line.promoPrice)}
                  </p>
                ) : null}
                {exceedsStock(line) ? (
                  <p role="status" className="mt-1 text-xs text-danger">
                    Stock disponible: {formatQuantity(line.stock!, locale)}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  className="mb-1 block text-xs text-muted-foreground"
                  htmlFor={`qty-${lineKey(line)}`}
                >
                  Cantidad<span className="sr-only"> de {line.name}</span>
                </label>
                <Input
                  id={`qty-${lineKey(line)}`}
                  inputMode="decimal"
                  value={line.quantity}
                  aria-invalid={!valid}
                  onChange={(e) =>
                    dispatch({
                      type: 'quantity',
                      key: lineKey(line),
                      quantity: e.target.value,
                    })
                  }
                  className="text-right"
                />
                <Input
                  aria-label={`Vender por importe: ${line.name}`}
                  placeholder="o por importe"
                  inputMode="decimal"
                  title="Escribe cuánto quiere gastar y se calcula la cantidad"
                  onChange={(e) => {
                    const quantity = divideDecimal(
                      e.target.value,
                      effectivePrice(line),
                      3,
                    );
                    if (quantity)
                      dispatch({
                        type: 'quantity',
                        key: lineKey(line),
                        quantity,
                      });
                  }}
                  className="mt-1 text-right text-xs"
                />
              </div>
              <div>
                <label
                  className="mb-1 block text-xs whitespace-nowrap text-muted-foreground"
                  htmlFor={`disc-${lineKey(line)}`}
                >
                  Descuento %<span className="sr-only"> de {line.name}</span>
                </label>
                <Input
                  id={`disc-${lineKey(line)}`}
                  inputMode="decimal"
                  value={line.discountRate}
                  aria-invalid={!valid}
                  title="Descuento %"
                  onChange={(e) =>
                    dispatch({
                      type: 'discount',
                      key: lineKey(line),
                      discountRate: e.target.value,
                    })
                  }
                  className="text-right"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-11 self-end px-2 text-muted-foreground hover:text-danger"
                aria-label={`Quitar ${line.name}`}
                onClick={() => dispatch({ type: 'remove', key: lineKey(line) })}
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="rounded-lg border border-border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-end gap-2 border-b border-border pb-3">
          <div className="w-32">
            <label
              className="mb-1 block text-xs text-muted-foreground"
              htmlFor="disc-all"
            >
              Descuento a toda la venta %
            </label>
            <Input
              id="disc-all"
              inputMode="decimal"
              value={allRate}
              placeholder="0"
              onChange={(e) => setAllRate(e.target.value)}
              className="text-right"
            />
          </div>
          <Button
            variant="outline"
            disabled={busy || !isRate(allRate)}
            onClick={() => {
              dispatch({ type: 'discountAll', discountRate: allRate });
              setAllRate('');
            }}
          >
            Aplicar a todo
          </Button>
          <div className="w-32">
            <label
              className="mb-1 block text-xs text-muted-foreground"
              htmlFor="disc-fixed"
            >
              Descuento fijo ({currency})
            </label>
            <Input
              id="disc-fixed"
              inputMode="decimal"
              value={fixedDiscount}
              placeholder="0"
              aria-invalid={!isFixedDiscountValid(fixedDiscount)}
              onChange={(e) => onFixedDiscount(e.target.value)}
              className="text-right"
            />
          </div>
          <p className="basis-full text-xs text-muted-foreground">
            El % se aplica a cada línea; el descuento fijo es un importe que se
            reparte entre todas. Ambos se suman.
          </p>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Subtotal estimado
          </span>
          <span className="text-lg font-semibold tabular-nums">
            {money(estimateSubtotal(cart))}
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {combos.data?.length
            ? `Los combos (${combos.data.map((c) => c.name).join(', ')}) se descuentan al cobrar. `
            : ''}
          Sin descuentos manuales ni impuestos. Verás el total final antes de
          confirmar el pago.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              dispatch({ type: 'clear' });
              onFixedDiscount('');
            }}
            disabled={busy}
          >
            Vaciar
          </Button>
          <Button variant="outline" onClick={onHold} disabled={busy}>
            En espera
          </Button>
          <Button
            variant="outline"
            onClick={onQuote}
            disabled={busy || !isCartValid(cart)}
          >
            Cotizar
          </Button>
          <Button
            className="flex-1"
            onClick={onCheckout}
            disabled={
              busy || !isCartValid(cart) || !isFixedDiscountValid(fixedDiscount)
            }
          >
            {busy ? 'Preparando…' : 'Cobrar'}
          </Button>
        </div>
      </div>
    </div>
  );
}
