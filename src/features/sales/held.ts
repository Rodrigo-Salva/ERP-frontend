import { useState } from 'react';
import type { CartLine } from './cart';

/**
 * Ventas en espera: carritos guardados en este navegador. No reservan stock ni existen en
 * el servidor; al cobrar, precios y existencias se comprueban como en cualquier venta.
 */
export interface HeldSale {
  id: string;
  heldAt: string;
  lines: CartLine[];
  customerId: string;
  customerName?: string;
}

const storageKey = (scope: string) => `tendio:held-sales:${scope}`;

function read(scope: string): HeldSale[] {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(storageKey(scope)) ?? '[]',
    );
    return Array.isArray(value)
      ? (value as HeldSale[]).filter((s) => Array.isArray(s?.lines))
      : [];
  } catch {
    return [];
  }
}

export function useHeldSales(scope: string) {
  const [sales, setSales] = useState(() => read(scope));

  function change(update: (current: HeldSale[]) => HeldSale[]) {
    setSales((current) => {
      const next = update(current);
      try {
        localStorage.setItem(storageKey(scope), JSON.stringify(next));
      } catch {
        // Sin almacenamiento la espera dura mientras la pantalla siga abierta.
      }
      return next;
    });
  }

  return {
    sales,
    add(sale: Omit<HeldSale, 'id' | 'heldAt'>) {
      const entry = {
        ...sale,
        id: crypto.randomUUID(),
        heldAt: new Date().toISOString(),
      };
      change((current) => [...current, entry]);
    },
    remove: (id: string) =>
      change((current) => current.filter((s) => s.id !== id)),
  };
}
