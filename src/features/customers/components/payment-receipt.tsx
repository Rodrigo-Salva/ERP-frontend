'use client';

import { useOrganization } from '@/components/providers/organization-context';
import type { Account } from '../api';

/** Constancia de un abono. Como el recibo de venta, no es un comprobante fiscal. */
export function PaymentReceipt({
  customerName,
  entry,
  balance,
}: {
  customerName: string;
  entry: Account['entries'][number];
  balance: string;
}) {
  const { name, money, dateTime } = useOrganization();
  // En la cuenta el abono resta, así que llega en negativo.
  const paid = entry.amount.replace(/^-/, '');
  return (
    <article className="receipt space-y-2 text-sm">
      <header className="text-center">
        <h3 className="text-base font-semibold">{name}</h3>
        <p className="font-medium">Recibo de abono</p>
        <p>{dateTime(entry.at)}</p>
      </header>
      <dl className="space-y-1 border-t border-border pt-2">
        {[
          ['Cliente', customerName],
          ['Método', entry.detail],
          ['Abonado', money(paid)],
          ['Saldo actual', money(balance)],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt>{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-center text-xs">
        Constancia interna. No es un comprobante fiscal.
      </p>
    </article>
  );
}
