'use client';

import { useState } from 'react';

export interface CartItem {
  id: string;
  name: string;
  price: string;
  category: string | null;
  description: string | null;
  inStock: boolean;
  imageVersion: number | null;
}

interface Props {
  slug: string;
  currency: string;
  locale: string;
  items: CartItem[];
}

/** Productos del catálogo con carrito y envío del pedido, sin iniciar sesión. */
export function CatalogCart({ slug, currency, locale, items }: Props) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const money = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
      value,
    );
  const chosen = items.filter((i) => (qty[i.id] ?? 0) > 0);
  const total = chosen.reduce(
    (sum, i) => sum + Number(i.price) * (qty[i.id] ?? 0),
    0,
  );
  const set = (id: string, value: number) =>
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(99, value)) }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/catalogo/${slug}/pedido`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name,
          phone,
          ...(note.trim() ? { note } : {}),
          items: chosen.map((i) => ({ productId: i.id, quantity: qty[i.id] })),
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setError(data.message ?? 'No se pudo enviar el pedido');
      } else {
        setDone(true);
        setQty({});
      }
    } catch {
      setError('No se pudo enviar el pedido. Revisa tu conexión.');
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <div
        role="status"
        className="rounded-lg border border-border bg-card p-6 text-center"
      >
        <h2 className="text-lg font-semibold">¡Pedido enviado!</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          La tienda lo revisará y se pondrá en contacto contigo.
        </p>
        <button
          type="button"
          className="mt-4 text-sm underline"
          onClick={() => setDone(false)}
        >
          Hacer otro pedido
        </button>
      </div>
    );

  const groups = new Map<string, CartItem[]>();
  for (const item of items) {
    const key = item.category ?? 'Otros';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <>
      {[...groups].map(([category, list]) => (
        <section key={category} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{category}</h2>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {list.map((item) => (
              <li
                key={item.id}
                className="overflow-hidden rounded-lg border border-border bg-card"
              >
                {item.imageVersion ? (
                  // eslint-disable-next-line @next/next/no-img-element -- imagen servida por un proxy propio
                  <img
                    src={`/catalogo/${slug}/image/${item.id}?v=${item.imageVersion}`}
                    alt={item.name}
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                ) : (
                  <div
                    className="aspect-square w-full bg-muted"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1 p-3">
                  <p className="font-medium leading-tight">{item.name}</p>
                  {item.description ? (
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  ) : null}
                  <p className="font-semibold">{money(Number(item.price))}</p>
                  {item.inStock ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Quitar uno de ${item.name}`}
                        className="h-8 w-8 rounded-md border border-border"
                        onClick={() => set(item.id, (qty[item.id] ?? 0) - 1)}
                      >
                        −
                      </button>
                      <span aria-live="polite" className="w-6 text-center">
                        {qty[item.id] ?? 0}
                      </span>
                      <button
                        type="button"
                        aria-label={`Agregar uno de ${item.name}`}
                        className="h-8 w-8 rounded-md border border-border"
                        onClick={() => set(item.id, (qty[item.id] ?? 0) + 1)}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-destructive">Agotado</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {chosen.length > 0 ? (
        <form
          onSubmit={submit}
          className="sticky bottom-0 -mx-4 space-y-3 border-t border-border bg-background/95 p-4 shadow-lg backdrop-blur"
          aria-label="Tu pedido"
        >
          <p className="font-semibold">
            Tu pedido: {chosen.length} producto(s) · {money(total)}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Tu nombre
              <input
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2"
              />
            </label>
            <label className="text-sm">
              Tu WhatsApp o teléfono
              <input
                required
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2"
              />
            </label>
          </div>
          <label className="block text-sm">
            Nota (opcional)
            <input
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2"
            />
          </label>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60 sm:w-auto"
          >
            {busy ? 'Enviando…' : 'Enviar pedido'}
          </button>
          <p className="text-xs text-muted-foreground">
            Los precios son los de la tienda; ella confirmará tu pedido.
          </p>
        </form>
      ) : null}
    </>
  );
}
