'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { formatQuantity } from '@/lib/money';
import { PrivacySection } from './privacy-section';
import type { Customer } from '@/lib/api/types';

interface Profile {
  visits: number;
  spent: string;
  averageTicket: string;
  firstPurchaseAt: string | null;
  lastPurchaseAt: string | null;
  recent: Array<{
    id: string;
    folio: string | null;
    confirmedAt: string;
    total: string;
  }>;
  topProducts: Array<{ variantId: string; name: string; quantity: string }>;
  rewards: {
    rate: string;
    earned: string;
    redeemed: string;
    balance: string;
    tier?: { name: string; rate: string } | null;
    nextTier?: { name: string; rate: string; missing: string } | null;
  };
}

export function ProfileDialog({
  customer,
  onClose,
}: {
  customer: Customer | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={customer !== null}
      onClose={onClose}
      title={customer ? `Compras de ${customer.name}` : 'Compras'}
      className="w-[min(94vw,40rem)]"
    >
      {customer ? (
        <Body key={customer.id} customer={customer} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function Body({
  customer,
  onClose,
}: {
  customer: Customer;
  onClose: () => void;
}) {
  const { organizationId, money, dateTime, locale, isManager } =
    useOrganization();
  const query = useQuery({
    queryKey: [
      'organizations',
      organizationId,
      'customers',
      'profile',
      customer.id,
    ],
    queryFn: ({ signal }) =>
      api.get<Profile>(
        `/organizations/${organizationId}/customers/${customer.id}/profile`,
        { signal },
      ),
  });
  return (
    <QueryState query={query}>
      {(p) => (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <p className="text-sm text-muted-foreground">Ha comprado</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {money(p.spent)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.visits} {p.visits === 1 ? 'compra' : 'compras'}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-muted-foreground">Ticket promedio</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {money(p.averageTicket)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.lastPurchaseAt
                  ? `Última: ${dateTime(p.lastPurchaseAt)}`
                  : 'Sin compras'}
              </p>
            </Card>
            <Card>
              <p className="text-sm text-muted-foreground">Puntos</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {money(p.rewards.balance)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {Number(p.rewards.rate) > 0
                  ? `Gana el ${Number(p.rewards.rate)} % de lo que compra`
                  : 'Programa apagado (Configuración)'}
              </p>
              {p.rewards.tier && (
                <p className="mt-1 text-xs font-medium">
                  Nivel {p.rewards.tier.name}
                </p>
              )}
              {p.rewards.nextTier && (
                <p className="text-xs text-muted-foreground">
                  Le faltan {money(p.rewards.nextTier.missing)} para{' '}
                  {p.rewards.nextTier.name} ({Number(p.rewards.nextTier.rate)}{' '}
                  %)
                </p>
              )}
            </Card>
          </div>
          <section>
            <h3 className="mb-1 text-sm font-semibold">Lo que más lleva</h3>
            {p.topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no compra.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {p.topProducts.map((t) => (
                  <li key={t.variantId} className="flex justify-between py-1">
                    <span>{t.name}</span>
                    <span className="tabular-nums">
                      {formatQuantity(t.quantity, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h3 className="mb-1 text-sm font-semibold">Últimas compras</h3>
            <ul className="divide-y divide-border text-sm">
              {p.recent.map((sale) => (
                <li key={sale.id} className="flex justify-between py-1">
                  <span>
                    {sale.folio} · {dateTime(sale.confirmedAt)}
                  </span>
                  <span className="tabular-nums">{money(sale.total)}</span>
                </li>
              ))}
            </ul>
          </section>
          {isManager ? (
            <PrivacySection customer={customer} onDone={onClose} />
          ) : null}
        </div>
      )}
    </QueryState>
  );
}
