'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { QueryState } from '@/components/ui/data/query-state';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { fetchPriceLists, priceListsKey } from './price-lists-dialog';

export interface CustomerGroup {
  id: string;
  name: string;
  discountRate: string;
  wholesale: boolean;
  priceListId?: string | null;
}

export const groupsKey = (o: string) =>
  ['organizations', o, 'customer-groups'] as const;
export const fetchGroups = (o: string, signal?: AbortSignal) =>
  api.get<{ items: CustomerGroup[] }>(`/organizations/${o}/customer-groups`, {
    signal,
  });

/** Grupos de clientes con descuento y precio por mayor compartidos. */
export function GroupsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [wholesale, setWholesale] = useState(false);
  const [priceListId, setPriceListId] = useState('');
  const lists = useQuery({
    queryKey: priceListsKey(organizationId),
    queryFn: ({ signal }) => fetchPriceLists(organizationId, signal),
    enabled: open,
  });
  const query = useQuery({
    queryKey: groupsKey(organizationId),
    queryFn: ({ signal }) => fetchGroups(organizationId, signal),
    enabled: open,
  });
  const create = useApiMutation({
    mutationFn: () =>
      api.post<CustomerGroup>(
        `/organizations/${organizationId}/customer-groups`,
        {
          body: {
            name: name.trim(),
            discountRate: rate || '0',
            wholesale,
            priceListId: priceListId || null,
          },
        },
      ),
    invalidate: [groupsKey(organizationId)],
    successMessage: 'Grupo creado',
    onSuccess: () => {
      setName('');
      setRate('');
      setWholesale(false);
      setPriceListId('');
    },
  });
  const archive = useApiMutation({
    mutationFn: (g: CustomerGroup) =>
      api.patch<unknown>(
        `/organizations/${organizationId}/customer-groups/${g.id}`,
        { body: { archived: true } },
      ),
    invalidate: [groupsKey(organizationId)],
    successMessage: 'Grupo archivado',
  });
  const valid =
    name.trim().length > 0 && /^$|^(100|[1-9]?\d)(\.\d{1,2})?$/.test(rate);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Grupos de clientes"
      className="w-[min(94vw,36rem)]"
    >
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_6rem]">
          <Input
            aria-label="Nombre del grupo"
            placeholder="Ej.: Mayoristas, Empleados"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            aria-label="Descuento del grupo en porcentaje"
            placeholder="% desc."
            inputMode="decimal"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={wholesale}
            onChange={(e) => setWholesale(e.target.checked)}
          />
          Siempre precio por mayor
        </label>
        {lists.data?.items.length ? (
          <Select
            aria-label="Lista de precios del grupo"
            value={priceListId}
            onChange={(e) => setPriceListId(e.target.value)}
          >
            <option value="">Precios normales</option>
            {lists.data.items.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Button
          onClick={() => create.mutate()}
          disabled={!valid || create.isPending}
        >
          Crear grupo
        </Button>
        <QueryState query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aún no hay grupos.
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.items.map((g) => (
                  <li
                    key={g.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <span>
                      <span className="font-medium">{g.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {Number(g.discountRate)} % de descuento
                        {g.wholesale ? ' · precio por mayor' : ''}
                        {g.priceListId
                          ? ` · lista ${lists.data?.items.find((l) => l.id === g.priceListId)?.name ?? ''}`
                          : ''}
                      </span>
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={archive.isPending}
                      onClick={() => archive.mutate(g)}
                    >
                      Archivar
                    </Button>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryState>
      </div>
    </Dialog>
  );
}
