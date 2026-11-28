'use client';

import { useState, type FormEvent } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { useWarehouses } from '@/lib/queries/reference';
import { importProducts } from '../api';
import {
  decodeCsv,
  parseProducts,
  TEMPLATE,
  type ImportRow,
} from '../import-csv';

export function ImportDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const warehouses = useWarehouses(organizationId);
  const idem = useIdempotency();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [chosen, setChosen] = useState('');
  const [fileError, setFileError] = useState('');
  const warehouseId = chosen || (warehouses.data?.[0]?.id ?? '');
  const needsStock = rows.some((r) => /[1-9]/.test(r.initialStock ?? ''));

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        rows,
        warehouseId: needsStock ? warehouseId : undefined,
      };
      return importProducts(organizationId, body, idem.keyFor(body));
    },
    invalidate: [['organizations', organizationId]],
    successMessage: (r: { created: number }) =>
      `${r.created} productos importados`,
    onSuccess: () => {
      idem.renew();
      close();
    },
  });

  function close() {
    setRows([]);
    setFileError('');
    mutation.reset();
    onClose();
  }

  async function read(file: File | undefined) {
    setRows([]);
    setFileError('');
    mutation.reset();
    if (!file) return;
    try {
      setRows(parseProducts(decodeCsv(await file.arrayBuffer())));
    } catch (error) {
      setFileError(
        error instanceof Error ? error.message : 'No se pudo leer el archivo.',
      );
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (rows.length) mutation.mutate(undefined);
    else setFileError((current) => current || 'Elige un archivo CSV.');
  }

  // El servidor informa un problema por fila.
  const problems = mutation.error?.message.split(/\.\s+(?=Fila \d)/) ?? [];

  return (
    <FormDialog
      open={open}
      onClose={close}
      title="Importar productos"
      description="Desde Excel: Archivo → Guardar como → CSV. Se importa todo o nada."
      submitLabel="Importar"
      pending={mutation.isPending}
      onSubmit={submit}
    >
      <a
        className="text-sm font-medium text-primary underline"
        href={`data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${TEMPLATE}`)}`}
        download="plantilla-productos.csv"
      >
        Descargar plantilla
      </a>
      <FormField id="import-file" label="Archivo CSV" error={fileError}>
        <Input
          id="import-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => void read(e.target.files?.[0])}
        />
      </FormField>
      {rows.length ? (
        <p role="status" className="text-sm">
          {rows.length} {rows.length === 1 ? 'producto' : 'productos'} en el
          archivo.
        </p>
      ) : null}
      {needsStock ? (
        <FormField id="import-warehouse" label="Almacén del stock inicial">
          <Select
            id="import-warehouse"
            value={warehouseId}
            onChange={(e) => setChosen(e.target.value)}
          >
            {warehouses.data?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      {problems.length ? (
        <ul
          role="alert"
          className="max-h-40 overflow-y-auto text-sm text-danger"
        >
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
    </FormDialog>
  );
}
