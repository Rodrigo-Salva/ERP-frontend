'use client';

import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';
import type { PendingSale } from '../offline';

interface Props {
  open: boolean;
  sales: PendingSale[];
  online: boolean;
  syncing: boolean;
  onSync: () => void;
  onDiscard: (id: string) => void;
  onClose: () => void;
}

/** Ventas guardadas sin conexión: cuáles esperan y cuáles el servidor rechazó. */
export function PendingSalesDialog({
  open,
  sales,
  online,
  syncing,
  onSync,
  onDiscard,
  onClose,
}: Props) {
  const { money, dateTime } = useOrganization();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Ventas sin enviar"
      description={
        online
          ? 'Se envían solas; también puedes enviarlas ahora.'
          : 'Sin conexión. Se enviarán solas cuando vuelva Internet.'
      }
      className="w-[min(94vw,40rem)]"
    >
      {open ? (
        <div className="space-y-3">
          {sales.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay ventas pendientes.
            </p>
          ) : (
            <ul className="space-y-2">
              {sales.map((sale) => (
                <li
                  key={sale.id}
                  className="space-y-1 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {money(sale.estimatedTotal)} · {dateTime(sale.createdAt)}
                    </span>
                    <Badge
                      tone={sale.status === 'failed' ? 'danger' : 'warning'}
                    >
                      {sale.status === 'failed' ? 'Rechazada' : 'En espera'}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {sale.draft.lines.length}{' '}
                    {sale.draft.lines.length === 1 ? 'artículo' : 'artículos'}
                  </p>
                  {sale.error ? (
                    <p role="alert" className="text-destructive">
                      {sale.error} Revísala con el cliente y descártala; el
                      stock y la caja no se tocaron.
                    </p>
                  ) : null}
                  {sale.note ? (
                    <p className="text-amber-700">{sale.note}</p>
                  ) : null}
                  {sale.status === 'failed' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onDiscard(sale.id)}
                    >
                      Descartar
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cerrar
            </Button>
            <Button onClick={onSync} disabled={!online || syncing}>
              {syncing ? 'Enviando…' : 'Enviar ahora'}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
