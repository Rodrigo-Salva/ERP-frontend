'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { ExportLinks } from '@/components/shared/export-links';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { Dialog } from '@/components/ui/overlays/dialog';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { monthLabel, todayIn } from '@/lib/dates';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { money as moneySchema } from '@/lib/schemas/common';
import {
  addAdjustment,
  fetchSheet,
  payMonth,
  payrollExportUrl,
  payrollPrefix,
  removeAdjustment,
  sheetKey,
} from '../api';
import type { AdjustmentKind, PayrollRow } from '../types';
import { PayslipDialog } from './payslip-dialog';

const KIND: Record<AdjustmentKind, string> = {
  BONUS: 'Bono',
  ADVANCE: 'Adelanto',
  DEDUCTION: 'Descuento',
};

const shift = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export function SheetPanel() {
  const { organizationId, timeZone, money } = useOrganization();
  const current = todayIn(timeZone).slice(0, 7);
  const [month, setMonth] = useState(current);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [paying, setPaying] = useState<PayrollRow | null>(null);
  const [slip, setSlip] = useState<PayrollRow | null>(null);
  const query = useQuery({
    queryKey: sheetKey(organizationId, month),
    queryFn: ({ signal }) => fetchSheet(organizationId, month, signal),
  });
  // Al pagar se congelan faltas y ajustes: solo se paga un mes que ya terminó.
  const ended = month < current;
  const adjustingRow = query.data?.items.find(
    (r) => r.employeeId === adjusting,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label="Mes anterior"
          onClick={() => setMonth(shift(month, -1))}
        >
          ‹
        </Button>
        <span className="min-w-40 text-center text-sm font-medium">
          {monthLabel(`${month}-01`)}
        </span>
        <Button
          variant="outline"
          size="sm"
          aria-label="Mes siguiente"
          disabled={month >= current}
          onClick={() => setMonth(shift(month, 1))}
        >
          ›
        </Button>
        <div className="ml-auto">
          <ExportLinks
            label={`Planilla de ${monthLabel(`${month}-01`)}`}
            xlsx={payrollExportUrl(organizationId, month, 'xlsx')}
            csv={payrollExportUrl(organizationId, month, 'csv')}
          />
        </div>
        {query.data ? (
          <p className="text-sm">
            Total a pagar: <strong>{money(query.data.totalNet)}</strong>
          </p>
        ) : null}
      </div>
      {!ended ? (
        <p className="text-sm text-muted-foreground">
          Este mes todavía no termina: el sueldo se paga cuando acabe, para que
          cuenten todas las faltas.
        </p>
      ) : null}
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin personal este mes"
            description="Registra a tu equipo en la pestaña «Personal»."
          />
        }
      >
        {({ items }) => (
          <Table>
            <THead>
              <TR>
                <TH>Empleado</TH>
                <TH numeric>Sueldo base</TH>
                <TH numeric>Faltas</TH>
                <TH numeric>Bonos, comisión y extras</TH>
                <TH numeric>Adelantos y desc.</TH>
                <TH numeric>A pagar</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {items.map((r) => {
                const negative = r.net.startsWith('-');
                return (
                  <TR key={r.employeeId}>
                    <TD>
                      <span className="font-medium">{r.name}</span>
                      {r.paidAt ? (
                        <>
                          {' '}
                          <Badge tone="success">Pagado</Badge>
                        </>
                      ) : null}
                      {r.lateDays > 0 ? (
                        <span className="block text-xs text-muted-foreground">
                          {r.lateDays}{' '}
                          {r.lateDays === 1 ? 'tardanza' : 'tardanzas'} ·{' '}
                          {r.lateMinutes} min
                        </span>
                      ) : null}
                    </TD>
                    <TD numeric>{money(r.baseSalary)}</TD>
                    <TD numeric>
                      {r.absentDays > 0
                        ? `${r.absentDays} · −${money(r.absenceDiscount)}`
                        : '0'}
                    </TD>
                    <TD numeric>
                      {money(
                        String(
                          Number(r.bonuses) +
                            Number(r.commission) +
                            Number(r.overtime),
                        ),
                      )}
                      {Number(r.commission) > 0 ? (
                        <span className="block text-xs text-muted-foreground">
                          comisión {money(r.commission)}
                        </span>
                      ) : null}
                      {r.overtimeMinutes > 0 ? (
                        <span className="block text-xs text-muted-foreground">
                          {r.overtimeMinutes} min extra
                          {Number(r.overtime) > 0
                            ? ` · ${money(r.overtime)}`
                            : ' (sin pago)'}
                        </span>
                      ) : null}
                    </TD>
                    <TD numeric>
                      −
                      {money(String(Number(r.advances) + Number(r.deductions)))}
                    </TD>
                    <TD numeric>
                      <strong className={negative ? 'text-danger' : undefined}>
                        {money(r.net)}
                      </strong>
                    </TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        {!r.paidAt ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Ajustes de ${r.name}`}
                              onClick={() => setAdjusting(r.employeeId)}
                            >
                              Ajustes
                            </Button>
                            <Button
                              size="sm"
                              aria-label={`Pagar a ${r.name}`}
                              disabled={negative || !ended}
                              onClick={() => setPaying(r)}
                            >
                              Pagar
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Ver ajustes de ${r.name}`}
                              onClick={() => setAdjusting(r.employeeId)}
                            >
                              Detalle
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Boleta de ${r.name}`}
                              onClick={() => setSlip(r)}
                            >
                              Boleta
                            </Button>
                          </>
                        )}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </tbody>
          </Table>
        )}
      </QueryState>
      <AdjustDialog
        row={adjustingRow ?? null}
        month={month}
        onClose={() => setAdjusting(null)}
      />
      <PayDialog row={paying} month={month} onClose={() => setPaying(null)} />
      <PayslipDialog row={slip} month={month} onClose={() => setSlip(null)} />
    </div>
  );
}

function AdjustDialog({
  row,
  month,
  onClose,
}: {
  row: PayrollRow | null;
  month: string;
  onClose: () => void;
}) {
  return row ? (
    <AdjustForm
      key={row.employeeId}
      row={row}
      month={month}
      onClose={onClose}
    />
  ) : null;
}

function AdjustForm({
  row,
  month,
  onClose,
}: {
  row: PayrollRow;
  month: string;
  onClose: () => void;
}) {
  const { organizationId, money } = useOrganization();
  const [kind, setKind] = useState<AdjustmentKind>('BONUS');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const valid = moneySchema.safeParse(amount).success && /[1-9]/.test(amount);
  const add = useApiMutation({
    mutationFn: () =>
      addAdjustment(organizationId, {
        employeeId: row.employeeId,
        month,
        kind,
        amount: amount.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    invalidate: [payrollPrefix(organizationId)],
    successMessage: 'Ajuste anotado',
    onSuccess: () => {
      setAmount('');
      setNote('');
    },
  });
  const remove = useApiMutation({
    mutationFn: (id: string) => removeAdjustment(organizationId, id),
    invalidate: [payrollPrefix(organizationId)],
    successMessage: 'Ajuste quitado',
  });
  const locked = row.paidAt !== null;

  return (
    <Dialog open onClose={onClose} title={`Ajustes de ${row.name}`}>
      <div className="space-y-4">
        {row.adjustments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Sin bonos, adelantos ni descuentos este mes.
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {row.adjustments.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <span className="flex-1">
                  {KIND[a.kind]} · {money(a.amount)}
                  {a.note ? ` — ${a.note}` : ''}
                </span>
                {!locked ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(a.id)}
                  >
                    Quitar
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!locked ? (
          <form
            className="space-y-3 border-t border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) add.mutate();
            }}
          >
            <FormField id="adj-kind" label="Tipo">
              <Select
                id="adj-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as AdjustmentKind)}
              >
                <option value="BONUS">Bono (suma)</option>
                <option value="ADVANCE">Adelanto (resta)</option>
                <option value="DEDUCTION">Descuento (resta)</option>
              </Select>
            </FormField>
            <FormField id="adj-amount" label="Monto">
              <Input
                id="adj-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </FormField>
            <FormField id="adj-note" label="Nota (opcional)">
              <Input
                id="adj-note"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </FormField>
            <Button type="submit" disabled={!valid || add.isPending}>
              Anotar ajuste
            </Button>
          </form>
        ) : (
          <p className="text-xs text-muted-foreground">
            El sueldo de este mes ya se pagó: no se puede cambiar.
          </p>
        )}
      </div>
    </Dialog>
  );
}

function PayDialog({
  row,
  month,
  onClose,
}: {
  row: PayrollRow | null;
  month: string;
  onClose: () => void;
}) {
  const { organizationId, money } = useOrganization();
  const mutation = useApiMutation({
    mutationFn: (r: PayrollRow) =>
      payMonth(organizationId, r.employeeId, month),
    invalidate: [
      payrollPrefix(organizationId),
      ['organizations', organizationId, 'expenses'],
    ],
    successMessage: 'Sueldo pagado y registrado como gasto',
    onSuccess: onClose,
  });
  return (
    <FormDialog
      open={row !== null}
      onClose={onClose}
      title="Pagar sueldo"
      description={
        row
          ? `${row.name} · ${monthLabel(`${month}-01`)} · ${money(row.net)}`
          : undefined
      }
      submitLabel="Pagar"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (row) mutation.mutate(row);
      }}
    >
      <p className="text-sm text-muted-foreground">
        Se registrará un gasto «Sueldos» por el monto a pagar y las cifras del
        mes quedarán congeladas.
      </p>
    </FormDialog>
  );
}
