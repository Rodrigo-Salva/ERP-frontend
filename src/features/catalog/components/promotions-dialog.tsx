'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import {
  VariantPicker,
  type PickedVariant,
} from '@/components/shared/variant-picker';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Input } from '@/components/ui/forms/input';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { money as moneySchema } from '@/lib/schemas/common';

type Kind = 'PERCENT' | 'BUY_X_PAY_Y' | 'PRICE';

interface Promotion {
  id: string;
  name: string;
  kind: Kind;
  percent: string | null;
  buyQty: number | null;
  payQty: number | null;
  specialPrice: string | null;
  validFrom: string | null;
  validUntil: string | null;
  weekdays: number[];
  startTime: string | null;
  endTime: string | null;
  items: Array<{ variantId: string; name: string }>;
}

const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const key = (organizationId: string) =>
  ['organizations', organizationId, 'promotions'] as const;

export function PromotionsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Promociones"
      description="Ofertas que se aplican solas en el punto de venta, por fechas, días y horario."
      className="w-[min(94vw,46rem)]"
      confirmOnClose
    >
      {open ? <Body /> : null}
    </Dialog>
  );
}

function describe(p: Promotion, money: (v: string) => string) {
  const what =
    p.kind === 'PERCENT'
      ? `${Number(p.percent)} % de descuento`
      : p.kind === 'BUY_X_PAY_Y'
        ? `Lleva ${p.buyQty}, paga ${p.payQty}`
        : `Precio especial ${money(p.specialPrice ?? '0')}`;
  const when = [
    p.validFrom || p.validUntil
      ? `${p.validFrom?.slice(0, 10) ?? '…'} al ${p.validUntil?.slice(0, 10) ?? '…'}`
      : null,
    p.weekdays.length ? p.weekdays.map((d) => DAYS[d]).join(', ') : null,
    p.startTime && p.endTime ? `${p.startTime}–${p.endTime}` : null,
  ].filter(Boolean);
  return `${what}${when.length ? ` · ${when.join(' · ')}` : ' · siempre'}`;
}

function Body() {
  const { organizationId, money } = useOrganization();
  const [creating, setCreating] = useState(false);
  const base = `/organizations/${organizationId}/promotions`;
  const query = useQuery({
    queryKey: key(organizationId),
    queryFn: ({ signal }) => api.get<Promotion[]>(base, { signal }),
  });
  const archive = useApiMutation({
    mutationFn: (id: string) =>
      api.post<unknown>(`${base}/${id}/archive`, { body: {} }),
    invalidate: [key(organizationId)],
    successMessage: 'Promoción archivada',
  });

  return (
    <div className="space-y-4">
      <QueryState query={query}>
        {(promotions) =>
          promotions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no tienes promociones.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {promotions.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {describe(p, money)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.items.map((i) => i.name).join(', ')}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Archivar ${p.name}`}
                    disabled={archive.isPending}
                    onClick={() => archive.mutate(p.id)}
                  >
                    Archivar
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
      {creating ? (
        <PromotionForm onDone={() => setCreating(false)} />
      ) : (
        <Button variant="outline" onClick={() => setCreating(true)}>
          Nueva promoción
        </Button>
      )}
    </div>
  );
}

function PromotionForm({ onDone }: { onDone: () => void }) {
  const { organizationId } = useOrganization();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('BUY_X_PAY_Y');
  const [percent, setPercent] = useState('');
  const [buyQty, setBuyQty] = useState('2');
  const [payQty, setPayQty] = useState('1');
  const [price, setPrice] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [items, setItems] = useState<PickedVariant[]>([]);

  const whole = (v: string) => /^\d{1,3}$/.test(v);
  const kindOk =
    kind === 'PERCENT'
      ? /^\d{1,3}(\.\d{1,2})?$/.test(percent) &&
        Number(percent) > 0 &&
        Number(percent) <= 100
      : kind === 'BUY_X_PAY_Y'
        ? whole(buyQty) &&
          whole(payQty) &&
          Number(buyQty) >= 2 &&
          Number(payQty) < Number(buyQty)
        : moneySchema.safeParse(price).success;
  const windowOk = !!startTime === !!endTime;
  const datesOk = !validFrom || !validUntil || validFrom <= validUntil;
  const valid =
    name.trim() !== '' && kindOk && windowOk && datesOk && items.length > 0;

  const mutation = useApiMutation({
    mutationFn: () =>
      api.post<unknown>(`/organizations/${organizationId}/promotions`, {
        body: {
          name: name.trim(),
          kind,
          ...(kind === 'PERCENT' ? { percent } : {}),
          ...(kind === 'BUY_X_PAY_Y'
            ? { buyQty: Number(buyQty), payQty: Number(payQty) }
            : {}),
          ...(kind === 'PRICE' ? { specialPrice: price } : {}),
          ...(validFrom ? { validFrom } : {}),
          ...(validUntil ? { validUntil } : {}),
          weekdays,
          ...(startTime && endTime ? { startTime, endTime } : {}),
          variantIds: items.map((i) => i.id),
        },
      }),
    invalidate: [key(organizationId)],
    successMessage: 'Promoción creada',
    onSuccess: onDone,
  });

  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <h3 className="text-sm font-semibold">Nueva promoción</h3>
      <label className="block space-y-1.5 text-sm font-medium">
        Nombre
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="space-y-1 text-sm">
        <legend className="font-medium">Tipo de oferta</legend>
        {(
          [
            ['BUY_X_PAY_Y', 'Lleva X, paga Y (2x1, 3x2…)'],
            ['PERCENT', 'Porcentaje de descuento'],
            ['PRICE', 'Precio especial por unidad'],
          ] as const
        ).map(([value, text]) => (
          <label key={value} className="flex items-center gap-2">
            <input
              type="radio"
              name="promo-kind"
              checked={kind === value}
              onChange={() => setKind(value)}
            />
            {text}
          </label>
        ))}
      </fieldset>
      {kind === 'BUY_X_PAY_Y' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 text-sm font-medium">
            Lleva
            <Input
              inputMode="numeric"
              value={buyQty}
              onChange={(e) => setBuyQty(e.target.value)}
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Paga
            <Input
              inputMode="numeric"
              value={payQty}
              onChange={(e) => setPayQty(e.target.value)}
            />
          </label>
        </div>
      ) : kind === 'PERCENT' ? (
        <label className="block space-y-1.5 text-sm font-medium">
          Descuento (%)
          <Input
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
          />
        </label>
      ) : (
        <label className="block space-y-1.5 text-sm font-medium">
          Precio especial
          <Input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          Desde (opcional)
          <Input
            type="date"
            value={validFrom}
            onChange={(e) => setValidFrom(e.target.value)}
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Hasta (opcional)
          <Input
            type="date"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </label>
      </div>
      <fieldset className="space-y-1 text-sm">
        <legend className="font-medium">Días (ninguno = todos)</legend>
        <div className="flex flex-wrap gap-3">
          {DAYS.map((day, index) => (
            <label key={day} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={weekdays.includes(index)}
                onChange={(e) =>
                  setWeekdays(
                    e.target.checked
                      ? [...weekdays, index]
                      : weekdays.filter((d) => d !== index),
                  )
                }
              />
              {day}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          Desde la hora (opcional)
          <Input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Hasta la hora
          <Input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </label>
      </div>
      {!windowOk ? (
        <p role="alert" className="text-xs text-danger">
          Indica la hora de inicio y la de fin.
        </p>
      ) : null}
      {!datesOk ? (
        <p role="alert" className="text-xs text-danger">
          La fecha final es anterior a la inicial.
        </p>
      ) : null}
      <ul className="space-y-1 text-sm">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            <span className="mr-auto">{item.label}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setItems(items.filter((i) => i.id !== item.id))}
            >
              Quitar
            </Button>
          </li>
        ))}
      </ul>
      <VariantPicker
        placeholder="Añadir un artículo a la promoción"
        onPick={(variant) => {
          if (!items.some((i) => i.id === variant.id))
            setItems([...items, variant]);
        }}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={onDone}
          disabled={mutation.isPending}
        >
          Cancelar
        </Button>
        <Button
          onClick={() => mutation.mutate()}
          disabled={!valid || mutation.isPending}
        >
          {mutation.isPending ? 'Guardando…' : 'Guardar promoción'}
        </Button>
      </div>
    </div>
  );
}
