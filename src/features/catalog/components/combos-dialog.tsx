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
import { formatQuantity } from '@/lib/money';
import {
  money as moneySchema,
  quantity as quantitySchema,
} from '@/lib/schemas/common';

interface Combo {
  id: string;
  name: string;
  price: string;
  items: Array<{ id: string; name: string; quantity: string }>;
}

const key = (organizationId: string) =>
  ['organizations', organizationId, 'combos'] as const;

export function CombosDialog({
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
      title="Combos"
      description="Varios artículos a un precio conjunto. Se aplican solos cuando el carrito los tiene completos."
      className="w-[min(94vw,44rem)]"
      confirmOnClose
    >
      {open ? <Body /> : null}
    </Dialog>
  );
}

function Body() {
  const { organizationId, money, locale } = useOrganization();
  const [creating, setCreating] = useState(false);
  const base = `/organizations/${organizationId}/combos`;
  const query = useQuery({
    queryKey: key(organizationId),
    queryFn: ({ signal }) => api.get<Combo[]>(base, { signal }),
  });
  const archive = useApiMutation({
    mutationFn: (id: string) =>
      api.post<unknown>(`${base}/${id}/archive`, { body: {} }),
    invalidate: [key(organizationId)],
    successMessage: 'Combo archivado',
  });

  return (
    <div className="space-y-4">
      <QueryState query={query}>
        {(combos) =>
          combos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no tienes combos.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {combos.map((combo) => (
                <li
                  key={combo.id}
                  className="flex items-center justify-between gap-3 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {combo.name} · {money(combo.price)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {combo.items
                        .map(
                          (i) =>
                            `${formatQuantity(i.quantity, locale)} × ${i.name}`,
                        )
                        .join(' + ')}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={archive.isPending}
                    onClick={() => archive.mutate(combo.id)}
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
        <ComboForm onDone={() => setCreating(false)} />
      ) : (
        <Button variant="outline" onClick={() => setCreating(true)}>
          Nuevo combo
        </Button>
      )}
    </div>
  );
}

interface Item {
  variant: PickedVariant;
  quantity: string;
}

function ComboForm({ onDone }: { onDone: () => void }) {
  const { organizationId, money } = useOrganization();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [adding, setAdding] = useState(true);
  const list = items.reduce(
    (sum, i) =>
      quantitySchema.safeParse(i.quantity).success
        ? sum + Number(i.variant.price) * Number(i.quantity)
        : sum,
    0,
  );
  const valid =
    name.trim() !== '' &&
    moneySchema.safeParse(price).success &&
    items.length >= 2 &&
    items.every((i) => quantitySchema.safeParse(i.quantity).success);

  const mutation = useApiMutation({
    mutationFn: () =>
      api.post<unknown>(`/organizations/${organizationId}/combos`, {
        body: {
          name: name.trim(),
          price,
          items: items.map((i) => ({
            variantId: i.variant.id,
            quantity: i.quantity,
          })),
        },
      }),
    invalidate: [key(organizationId)],
    successMessage: 'Combo creado',
    onSuccess: onDone,
  });

  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <h3 className="text-sm font-semibold">Nuevo combo</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          Nombre
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Precio del combo
          <Input
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      </div>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={item.variant.id} className="flex items-center gap-2 text-sm">
            <span className="mr-auto">
              {item.variant.label}{' '}
              <span className="text-muted-foreground">
                ({money(item.variant.price)} c/u)
              </span>
            </span>
            <Input
              aria-label={`Cantidad de ${item.variant.label}`}
              inputMode="decimal"
              value={item.quantity}
              onChange={(e) =>
                setItems(
                  items.map((i, n) =>
                    n === index ? { ...i, quantity: e.target.value } : i,
                  ),
                )
              }
              className="w-20 text-right"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setItems(items.filter((_, n) => n !== index))}
            >
              Quitar
            </Button>
          </li>
        ))}
      </ul>
      {adding || items.length < 2 ? (
        <VariantPicker
          placeholder="Añadir un artículo al combo"
          onPick={(variant) => {
            if (!items.some((i) => i.variant.id === variant.id))
              setItems([...items, { variant, quantity: '1' }]);
            setAdding(false);
          }}
        />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          Añadir otro artículo
        </Button>
      )}
      {items.length >= 2 ? (
        <p className="text-xs text-muted-foreground">
          Por separado cuestan {money(list.toFixed(2))}.
        </p>
      ) : null}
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
          {mutation.isPending ? 'Guardando…' : 'Guardar combo'}
        </Button>
      </div>
    </div>
  );
}
