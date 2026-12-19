'use client';

import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { api } from '@/lib/api/client';
import { decodeCsv } from '@/lib/csv';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  CUSTOMER_TEMPLATE,
  parseCustomers,
  type CustomerRow,
} from '../import-csv';

/** Carga masiva de clientes desde un CSV de Excel. */
export function CustomersImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [consent, setConsent] = useState(false);
  const [fileError, setFileError] = useState('');
  const mutation = useApiMutation({
    mutationFn: () =>
      api.post<{ created: number; skipped: number }>(
        `/organizations/${organizationId}/customers/import`,
        { body: { consent: true, rows } },
      ),
    invalidate: [['organizations', organizationId]],
    successMessage: (r) =>
      `${r.created} clientes importados${r.skipped ? `, ${r.skipped} ya existían` : ''}`,
    onSuccess: close,
  });
  function close() {
    setRows([]);
    setConsent(false);
    setFileError('');
    mutation.reset();
    onClose();
  }
  async function read(file: File | undefined) {
    setRows([]);
    setFileError('');
    if (!file) return;
    try {
      setRows(parseCustomers(decodeCsv(await file.arrayBuffer())));
    } catch (error) {
      setFileError(
        error instanceof Error ? error.message : 'No se pudo leer el archivo.',
      );
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!rows.length) setFileError((c) => c || 'Elige un archivo CSV.');
    else if (consent) mutation.mutate();
    else
      setFileError('Confirma que los clientes autorizaron guardar sus datos.');
  }
  return (
    <FormDialog
      open={open}
      onClose={close}
      title="Importar clientes"
      description="Desde Excel: Archivo → Guardar como → CSV. Los nombres que ya existen se saltan."
      submitLabel="Importar"
      pending={mutation.isPending}
      onSubmit={submit}
    >
      <a
        className="text-sm font-medium text-primary underline"
        href={`data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${CUSTOMER_TEMPLATE}`)}`}
        download="plantilla-clientes.csv"
      >
        Descargar plantilla
      </a>
      <FormField id="cimport-file" label="Archivo CSV" error={fileError}>
        <Input
          id="cimport-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => void read(e.target.files?.[0])}
        />
      </FormField>
      {rows.length ? (
        <p role="status" className="text-sm">
          {rows.length} {rows.length === 1 ? 'cliente' : 'clientes'} en el
          archivo.
        </p>
      ) : null}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        Los clientes de este archivo autorizaron que guarde sus datos.
      </label>
    </FormDialog>
  );
}
