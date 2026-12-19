'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/ui/overlays/toast';
import { cashKeys } from '@/lib/queries/cash';
import { confirmSale, createDraft, variantSearchKey } from './api';
import {
  newPendingSale,
  readPending,
  syncOne,
  writePending,
  type PendingSale,
} from './offline';

/** Estado de la conexión del navegador (avisa al instante al perderla o recuperarla). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

const RETRY_EVERY_MS = 30_000;

/** Cola de ventas sin conexión de una tienda: guardar, enviar solas y descartar. */
export function useOfflineSales(organizationId: string) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [sales, setSales] = useState<PendingSale[]>(() =>
    typeof window === 'undefined' ? [] : readPending(organizationId),
  );
  const [syncing, setSyncing] = useState(false);
  const busy = useRef(false);

  const store = useCallback(
    (next: PendingSale[]) => {
      setSales(next);
      writePending(organizationId, next);
    },
    [organizationId],
  );

  const enqueue = useCallback(
    (input: Parameters<typeof newPendingSale>[0]) => {
      const entry = newPendingSale(input);
      store([...readPending(organizationId), entry]);
      return entry;
    },
    [organizationId, store],
  );

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    let sent = 0;
    try {
      const queue = readPending(organizationId);
      const result: PendingSale[] = [];
      let offline = false;
      for (const entry of queue) {
        if (offline || entry.status === 'failed') {
          result.push(entry);
          continue;
        }
        const outcome = await syncOne(entry, {
          createDraft: (body) => createDraft(organizationId, body),
          confirm: (id, payment, total, key) =>
            confirmSale(
              organizationId,
              id,
              [
                {
                  methodId: payment.methodId,
                  amount: total,
                  ...(payment.reference
                    ? { reference: payment.reference }
                    : {}),
                },
              ],
              total,
              key,
            ),
        });
        if (outcome.kind === 'done') sent += 1;
        else {
          result.push(outcome.entry);
          if (outcome.kind === 'retry') offline = true;
        }
      }
      store(result);
    } finally {
      busy.current = false;
      setSyncing(false);
    }
    if (sent > 0) {
      toast.success(
        sent === 1
          ? 'Se envió 1 venta pendiente'
          : `Se enviaron ${sent} ventas pendientes`,
      );
      for (const key of [
        ['organizations', organizationId, 'sales'],
        ['organizations', organizationId, 'inventory'],
        ['organizations', organizationId, 'dashboard'],
        ['organizations', organizationId, 'customers'],
        variantSearchKey(organizationId),
        cashKeys.all(organizationId),
      ])
        void queryClient.invalidateQueries({ queryKey: key });
    }
  }, [organizationId, queryClient, store, toast]);

  const waiting = sales.filter((s) => s.status === 'pending').length;

  // Al volver la conexión, y cada 30 segundos mientras haya algo por enviar.
  useEffect(() => {
    if (!online || waiting === 0) return;
    void sync();
    const timer = setInterval(() => void sync(), RETRY_EVERY_MS);
    return () => clearInterval(timer);
  }, [online, waiting, sync]);

  return {
    online,
    sales,
    waiting,
    failed: sales.length - waiting,
    syncing,
    enqueue,
    sync,
    discard: (id: string) =>
      store(readPending(organizationId).filter((s) => s.id !== id)),
  };
}
