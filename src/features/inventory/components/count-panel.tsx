'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { VariantPicker } from '@/components/shared/variant-picker';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { api } from '@/lib/api/client';
import { isDecimal, subtractDecimal } from '@/lib/decimal';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { formatQuantity } from '@/lib/money';
import { useWarehouses } from '@/lib/queries/reference';

interface Line {
  variantId: string;
  label: string;
  expected: string;
  counted: string;
}

/** Conteo físico: se anota lo que hay en el estante y se ajustan las diferencias juntas. */
export function CountPanel() {
  const { organizationId, locale } = useOrganization();
  const warehouses = useWarehouses(organizationId);
  const idem = useIdempotency();
  const [chosen, setChosen] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [reason, setReason] = useState('Conteo de inventario');
  const warehouseId = chosen || (warehouses.data?.[0]?.id ?? '');
  const ready =
    lines.length > 0 &&
    reason.trim().length >= 3 &&
    lines.every((l) => /^\d+(\.\d{1,3})?$/.test(l.counted));

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        warehouseId,
        reason: reason.trim(),
        lines: lines.map(({ variantId, expected, counted }) => ({
          variantId,
          expected,
          counted,
        })),
      };
      return api.post<{ adjusted: number }>(
        `/organizations/${organizationId}/inventory/counts`,
        { body, idempotencyKey: idem.keyFor(body) },
      );
    },
    invalidate: [['organizations', organizationId]],
    successMessage: (r: { adjusted: number }) =>
      `Conteo guardado: ${r.adjusted} ajustes`,
    onSuccess: () => {
      idem.renew();
      setLines([]);
    },
  });

  const difference = (line: Line) =>
    isDecimal(line.counted)
      ? subtractDecimal(line.counted, line.expected)
      : null;

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Select
          aria-label="Almacén a contar"
          value={warehouseId}
          onChange={(e) => {
            setChosen(e.target.value);
            setLines([]); // las existencias son de cada almacén
          }}
        >
          {warehouses.data?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
      </div>
      <VariantPicker
        warehouseId={warehouseId}
        placeholder="Busca o escanea cada artículo que cuentes"
        onPick={(v) =>
          setLines((current) =>
            current.some((l) => l.variantId === v.id)
              ? current
              : [
                  ...current,
                  {
                    variantId: v.id,
                    label: v.label,
                    expected: v.stock ?? '0',
                    counted: '',
                  },
                ],
          )
        }
      />
      {lines.length ? (
        <>
          <Table>
            <THead>
              <TR>
                <TH>Artículo</TH>
                <TH numeric>Según sistema</TH>
                <TH numeric>Contado</TH>
                <TH numeric>Diferencia</TH>
                <TH>
                  <span className="sr-only">Quitar</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {lines.map((line) => (
                <TR key={line.variantId}>
                  <TD>{line.label}</TD>
                  <TD numeric>{formatQuantity(line.expected, locale)}</TD>
                  <TD numeric>
                    <Input
                      aria-label={`Contado de ${line.label}`}
                      inputMode="decimal"
                      value={line.counted}
                      className="ml-auto w-24 text-right"
                      onChange={(e) =>
                        setLines(
                          lines.map((l) =>
                            l.variantId === line.variantId
                              ? { ...l, counted: e.target.value }
                              : l,
                          ),
                        )
                      }
                    />
                  </TD>
                  <TD numeric>
                    {difference(line) === null
                      ? '—'
                      : formatQuantity(difference(line)!, locale)}
                  </TD>
                  <TD>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Quitar ${line.label} del conteo`}
                      onClick={() =>
                        setLines(
                          lines.filter((l) => l.variantId !== line.variantId),
                        )
                      }
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
          <FormField id="count-reason" label="Nota del conteo">
            <Input
              id="count-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
          <Button
            disabled={!ready || mutation.isPending}
            onClick={() => mutation.mutate(undefined)}
          >
            Guardar conteo
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Solo se ajustan los artículos que agregues aquí.
        </p>
      )}
    </div>
  );
}
