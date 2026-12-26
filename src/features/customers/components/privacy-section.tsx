'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, Merge, UserX } from 'lucide-react';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import type { Customer } from '@/lib/api/types';
import { customersKey, customersPrefix, fetchCustomers } from '../api';

const base = (o: string, id: string) => `/organizations/${o}/customers/${id}`;

/** Descarga un objeto como archivo JSON desde el navegador. */
function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Derechos sobre los datos personales: descargar lo guardado y borrar la identidad. */
export function PrivacySection({
  customer,
  onDone,
}: {
  customer: Customer;
  onDone: () => void;
}) {
  const { organizationId } = useOrganization();
  const [erasing, setErasing] = useState(false);
  const [reason, setReason] = useState('');
  const [merging, setMerging] = useState(false);
  const [search, setSearch] = useState('');
  const [intoId, setIntoId] = useState('');

  const searchParams = { q: search.trim(), limit: 20 };
  const candidates = useQuery({
    queryKey: customersKey(organizationId, searchParams),
    queryFn: ({ signal }) =>
      fetchCustomers(organizationId, searchParams, signal),
    enabled: merging && search.trim().length >= 2,
  });
  const options = (candidates.data?.items ?? []).filter(
    (c) => c.id !== customer.id && !c.anonymizedAt,
  );

  const merge = useApiMutation({
    mutationFn: () =>
      api.post<unknown>(`${base(organizationId, customer.id)}/merge`, {
        body: { intoId },
      }),
    invalidate: [customersPrefix(organizationId)],
    successMessage: 'Clientes unidos',
    onSuccess: () => {
      setMerging(false);
      setSearch('');
      setIntoId('');
      onDone();
    },
  });

  const exportData = useApiMutation({
    mutationFn: () =>
      api.get<unknown>(`${base(organizationId, customer.id)}/data-export`),
    onSuccess: (data) => download(`datos-cliente-${customer.id}.json`, data),
    successMessage: 'Datos descargados',
  });

  const erase = useApiMutation({
    mutationFn: () =>
      api.post<unknown>(`${base(organizationId, customer.id)}/anonymize`, {
        body: { reason: reason.trim() },
      }),
    invalidate: [customersPrefix(organizationId)],
    successMessage: 'Datos personales borrados',
    onSuccess: () => {
      setErasing(false);
      setReason('');
      onDone();
    },
  });

  if (customer.anonymizedAt)
    return (
      <p className="text-sm text-muted-foreground">
        Los datos personales de este cliente ya se borraron.
      </p>
    );

  return (
    <section className="space-y-2 border-t border-border pt-3">
      <h3 className="text-sm font-semibold">Datos personales</h3>
      <p className="text-xs text-muted-foreground">
        Puedes entregarle a la persona todo lo que se guarda de ella, o borrar
        su identidad: las ventas y pagos se conservan, pero sin su nombre ni
        contacto. Borrar no se puede deshacer.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={exportData.isPending}
          onClick={() => exportData.mutate()}
        >
          <Download aria-hidden className="size-4" /> Descargar sus datos
        </Button>
        <Button variant="outline" size="sm" onClick={() => setErasing(true)}>
          <UserX aria-hidden className="size-4" /> Borrar sus datos
        </Button>
        {!customer.archivedAt && (
          <Button variant="outline" size="sm" onClick={() => setMerging(true)}>
            <Merge aria-hidden className="size-4" /> Unir con otro cliente
          </Button>
        )}
      </div>
      <FormDialog
        open={merging}
        onClose={() => setMerging(false)}
        title="Unir con otro cliente"
        description={`Toda la historia de ${customer.name} (compras, deuda, puntos, cotizaciones y citas) pasa al cliente que elijas, y esta ficha se archiva. No se puede deshacer.`}
        submitLabel="Unir clientes"
        pending={merge.isPending}
        onSubmit={(event) => {
          event.preventDefault();
          if (intoId) merge.mutate();
        }}
      >
        <FormField id="merge-search" label="Buscar el cliente que se queda">
          <Input
            id="merge-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setIntoId('');
            }}
          />
        </FormField>
        {options.length > 0 && (
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">
              Cliente que se queda
            </legend>
            {options.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="merge-into"
                  checked={intoId === c.id}
                  onChange={() => setIntoId(c.id)}
                />
                {c.name}
                {c.phone ? ` · ${c.phone}` : ''}
              </label>
            ))}
          </fieldset>
        )}
      </FormDialog>
      <FormDialog
        open={erasing}
        onClose={() => setErasing(false)}
        title="Borrar datos personales"
        description={`Se borrarán el nombre, correo, teléfono y cumpleaños de ${customer.name}. Su historial de compras se conserva sin nombre.`}
        submitLabel="Borrar datos"
        pending={erase.isPending}
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim().length >= 3) erase.mutate();
        }}
      >
        <FormField id="erase-reason" label="Motivo (queda en la auditoría)">
          <Input
            id="erase-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
      </FormDialog>
    </section>
  );
}
