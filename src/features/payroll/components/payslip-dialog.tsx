'use client';

import { useOrganization } from '@/components/providers/organization-context';
import { Printable } from '@/components/shared/printable';
import { Dialog } from '@/components/ui/overlays/dialog';
import { monthLabel } from '@/lib/dates';
import type { AdjustmentKind, PayrollRow } from '../types';

const KIND: Record<AdjustmentKind, string> = {
  BONUS: 'Bono',
  ADVANCE: 'Adelanto',
  DEDUCTION: 'Descuento',
};

/** Boleta de pago del mes: se ve en pantalla y sale por la impresora. */
export function PayslipDialog({
  row,
  month,
  onClose,
}: {
  row: PayrollRow | null;
  month: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={row !== null}
      onClose={onClose}
      title="Boleta de pago"
      description={
        row ? `${row.name} · ${monthLabel(`${month}-01`)}` : undefined
      }
    >
      {row ? (
        <Printable copy={<Slip row={row} month={month} />}>
          <Slip row={row} month={month} />
        </Printable>
      ) : null}
    </Dialog>
  );
}

function Slip({ row, month }: { row: PayrollRow; month: string }) {
  const { name: store, money, dateTime } = useOrganization();
  const line = (label: string, value: string, bold = false) => (
    <tr className={bold ? 'font-semibold' : undefined}>
      <td className="py-1">{label}</td>
      <td className="py-1 text-right tabular-nums">{value}</td>
    </tr>
  );
  return (
    <article className="receipt space-y-3 text-sm">
      <header className="text-center">
        <p className="text-base font-semibold">{store}</p>
        <p>Boleta de pago · {monthLabel(`${month}-01`)}</p>
      </header>
      <p>
        <strong>{row.name}</strong>
        {row.position ? ` · ${row.position}` : ''}
      </p>
      <table className="w-full border-y border-border">
        <tbody>
          {line('Sueldo base', money(row.baseSalary))}
          {row.absentDays > 0
            ? line(
                `Faltas (${row.absentDays} ${row.absentDays === 1 ? 'día' : 'días'})`,
                `− ${money(row.absenceDiscount)}`,
              )
            : null}
          {row.overtimeMinutes > 0
            ? line(
                `Horas extra (${Math.floor(row.overtimeMinutes / 60)} h ${row.overtimeMinutes % 60} min)`,
                `+ ${money(row.overtime)}`,
              )
            : null}
          {/[1-9]/.test(row.commission)
            ? line(
                `Comisión (sobre ${money(row.commissionBase)})`,
                `+ ${money(row.commission)}`,
              )
            : null}
          {/[1-9]/.test(row.bonuses)
            ? line('Bonos', `+ ${money(row.bonuses)}`)
            : null}
          {/[1-9]/.test(row.advances)
            ? line('Adelantos', `− ${money(row.advances)}`)
            : null}
          {/[1-9]/.test(row.deductions)
            ? line('Descuentos', `− ${money(row.deductions)}`)
            : null}
          {line('Neto pagado', money(row.net), true)}
        </tbody>
      </table>
      {row.adjustments.length > 0 ? (
        <ul className="text-xs">
          {row.adjustments.map((a) => (
            <li key={a.id}>
              {KIND[a.kind]} {money(a.amount)}
              {a.note ? ` — ${a.note}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs">
        Asistencia: {row.presentDays} {row.presentDays === 1 ? 'día' : 'días'}{' '}
        presente
        {row.justifiedDays > 0 ? `, ${row.justifiedDays} justificada(s)` : ''}
        {row.lateDays > 0
          ? `, ${row.lateDays} tardanza(s) (${row.lateMinutes} min)`
          : ''}
        .
      </p>
      {row.paidAt ? (
        <p className="text-xs">Pagado el {dateTime(row.paidAt)}</p>
      ) : null}
      <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs">
        <p className="border-t border-border pt-1">Empleador</p>
        <p className="border-t border-border pt-1">{row.name}</p>
      </div>
    </article>
  );
}
