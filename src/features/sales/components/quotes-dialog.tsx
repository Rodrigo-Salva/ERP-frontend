'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Printable } from '@/components/shared/printable';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Dialog } from '@/components/ui/overlays/dialog';
import { formatQuantity } from '@/lib/money';
import { Badge } from '@/components/ui/data/badge';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { fetchQuotes, quotesKey, sendQuoteWhatsapp } from '../api';
import type { Quote } from '../types';

/** Una cotización sirve hasta su fecha de vigencia. */
/** Se puede enviar o aceptar: sin vencer y sin venta cobrada. */
export const isOpenQuote = (quote: Quote) =>
  !quote.acceptedAt && Date.parse(quote.validUntil) >= Date.now();
const statusOf = (quote: Quote) =>
  quote.acceptedAt
    ? ({ label: 'Aceptada', tone: 'info' } as const)
    : isOpenQuote(quote)
      ? ({ label: 'Vigente', tone: 'success' } as const)
      : ({ label: 'Vencida', tone: 'neutral' } as const);

function QuoteView({ quote }: { quote: Quote }) {
  const { name, money, dateTime, locale } = useOrganization();
  return (
    <article className="receipt space-y-3 text-sm">
      <header className="text-center">
        <h3 className="text-base font-semibold">{name}</h3>
        <p className="font-medium">Cotización {quote.folio}</p>
        <p>{dateTime(quote.createdAt)}</p>
        {quote.customer ? <p>Cliente: {quote.customer.name}</p> : null}
      </header>
      <table className="w-full">
        <thead className="text-left">
          <tr>
            <th className="py-1 font-medium">Artículo</th>
            <th className="py-1 text-right font-medium">Cant.</th>
            <th className="py-1 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((line) => (
            <tr
              key={`${line.variantId}-${line.name}`}
              className="border-t border-border"
            >
              <td className="py-1">
                {line.name}
                <span className="block text-xs">{money(line.price)} c/u</span>
              </td>
              <td className="py-1 text-right tabular-nums">
                {formatQuantity(line.quantity, locale)}
              </td>
              <td className="py-1 text-right tabular-nums">
                {money(line.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex justify-between border-t border-border pt-2 text-base font-semibold">
        <span>Total</span>
        <span>{money(quote.total)}</span>
      </p>
      <p className="text-center text-xs">
        Válida hasta {dateTime(quote.validUntil)}. No es un comprobante.
      </p>
    </article>
  );
}

/** Lista de cotizaciones; abre una para imprimirla o pasarla al carrito. */
export function QuotesDialog({
  open,
  initial,
  onClose,
  onUse,
}: {
  open: boolean;
  /** Cotización recién creada: se muestra directamente. */
  initial: Quote | null;
  onClose: () => void;
  onUse: (quote: Quote) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Cotizaciones">
      {open ? <Body initial={initial} onUse={onUse} /> : null}
    </Dialog>
  );
}

function Body({
  initial,
  onUse,
}: {
  initial: Quote | null;
  onUse: (quote: Quote) => void;
}) {
  const { organizationId, money, dateTime } = useOrganization();
  const [selected, setSelected] = useState(initial);
  const whatsapp = useApiMutation({
    mutationFn: (quote: Quote) => sendQuoteWhatsapp(organizationId, quote.id),
    successMessage: 'Cotización enviada por WhatsApp',
  });
  const query = useQuery({
    queryKey: quotesKey(organizationId),
    queryFn: ({ signal }) => fetchQuotes(organizationId, signal),
  });

  if (selected)
    return (
      <Printable
        copy={<QuoteView quote={selected} />}
        actions={
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Ver todas
            </Button>
            {selected.customerId && isOpenQuote(selected) ? (
              <Button
                variant="outline"
                disabled={whatsapp.isPending}
                onClick={() => whatsapp.mutate(selected)}
              >
                Enviar por WhatsApp
              </Button>
            ) : null}
            <Button onClick={() => onUse(selected)}>Pasar al carrito</Button>
          </>
        }
      >
        <QuoteView quote={selected} />
        <p className="text-xs text-muted-foreground">
          {selected.acceptedAt
            ? 'Esta cotización ya se cobró.'
            : 'Al cobrar se usan los precios vigentes, no los de la cotización; la cotización queda aceptada.'}
        </p>
      </Printable>
    );

  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.items.length === 0}
      empty={<EmptyBlock title="Aún no hay cotizaciones" />}
    >
      {(data) => (
        <ul className="divide-y divide-border">
          {data.items.map((q) => (
            <li key={q.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="mr-auto">
                <span className="font-medium">{q.folio}</span>{' '}
                <Badge tone={statusOf(q).tone}>{statusOf(q).label}</Badge> ·{' '}
                {q.customer?.name ?? 'Sin cliente'}
                <span className="block text-xs text-muted-foreground">
                  {dateTime(q.createdAt)} · {money(q.total)}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setSelected(q)}>
                Abrir
              </Button>
            </li>
          ))}
        </ul>
      )}
    </QueryState>
  );
}
