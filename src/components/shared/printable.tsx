'use client';

import { Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/forms/select';
import { PAPER_OPTIONS, usePaper, type Paper } from '@/lib/hooks/use-paper';

/**
 * Documento imprimible: muestra el contenido y deja en <body> la copia que sale por la
 * impresora (ver estilos `.print-root`). Solo puede haber uno a la vez en pantalla.
 */
export function Printable({
  children,
  copy,
  actions,
}: {
  children: ReactNode;
  /** Versión para papel, sin nombres accesibles repetidos. */
  copy: ReactNode;
  actions?: ReactNode;
}) {
  const [paper, setPaper] = usePaper();
  return (
    <div className="space-y-4">
      {children}
      {createPortal(
        <div className="print-root" data-paper={paper}>
          {copy}
        </div>,
        document.body,
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <label htmlFor="receipt-paper" className="text-sm">
          Papel
        </label>
        <div className="mr-auto w-36">
          <Select
            id="receipt-paper"
            value={paper}
            onChange={(e) => setPaper(e.target.value as Paper)}
          >
            {PAPER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" /> Imprimir
        </Button>
        {actions}
      </div>
    </div>
  );
}
