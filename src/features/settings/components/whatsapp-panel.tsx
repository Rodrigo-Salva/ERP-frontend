'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge, type BadgeTone } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  fetchWhatsappNotifications,
  fetchWhatsappStatus,
  sendBirthdays,
  sendDebtReminders,
  linkWhatsapp,
  sendInstallmentReminders,
  settingsKey,
  settingsPrefix,
  unlinkWhatsapp,
  type WhatsappStatus,
} from '../api';

const STATE: Record<WhatsappStatus['state'], [string, BadgeTone]> = {
  connected: ['Conectado', 'success'],
  connecting: ['Conectando…', 'warning'],
  qr: ['Falta escanear el código QR', 'warning'],
  stopped: ['Detenido', 'neutral'],
  unreachable: ['Sin respuesta del servicio', 'danger'],
};
const KIND = {
  ORDER_DISPATCH: 'Pedido en camino',
  SALE_RECEIPT: 'Boleta de compra',
  OWNER_ALERT: 'Alerta al dueño',
  ORDER_STATUS: 'Estado de pedido',
  INSTALLMENT: 'Cuota',
  BIRTHDAY: 'Cumpleaños',
  SUPPLIER_ORDER: 'Pedido a proveedor',
  AUTO_REPLY: 'Respuesta automática',
  DEBT_REMINDER: 'Recordatorio de deuda',
} as const;

/** Estado de los avisos por WhatsApp, recordatorio de deudas y registro de lo enviado. */
export function WhatsappPanel() {
  const { organizationId } = useOrganization();
  const status = useQuery({
    queryKey: settingsKey(organizationId, 'whatsapp-status'),
    queryFn: ({ signal }) => fetchWhatsappStatus(organizationId, signal),
    // Mientras se vincula, se consulta seguido para renovar el QR y detectar el escaneo.
    refetchInterval: (query) =>
      query.state.data?.state === 'qr' ||
      query.state.data?.state === 'connecting'
        ? 3000
        : false,
  });
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const link = useApiMutation({
    mutationFn: () => linkWhatsapp(organizationId),
    invalidate: [settingsPrefix(organizationId)],
  });
  const unlink = useApiMutation({
    mutationFn: () => unlinkWhatsapp(organizationId),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: () => 'WhatsApp desvinculado',
  });
  const history = useQuery({
    queryKey: settingsKey(organizationId, 'whatsapp-notifications'),
    queryFn: ({ signal }) => fetchWhatsappNotifications(organizationId, signal),
  });
  const remind = useApiMutation({
    mutationFn: () => sendDebtReminders(organizationId),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: (r) =>
      r.sent === 0 && r.failed === 0
        ? 'No hay deudores a quienes recordar por ahora'
        : `Recordatorios pedidos: ${r.sent}${r.failed ? ` · con error: ${r.failed}` : ''}${r.pending ? ' · quedan más, vuelve a enviar' : ''}`,
  });

  const summary = (label: string) => (r: { sent: number; failed: number }) =>
    r.sent === 0 && r.failed === 0
      ? `${label}: no hay a quién avisar por ahora`
      : `${label}: ${r.sent} enviado(s)${r.failed ? ` · con error: ${r.failed}` : ''}`;
  const birthdays = useApiMutation({
    mutationFn: () => sendBirthdays(organizationId),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: summary('Cumpleaños'),
  });
  const installments = useApiMutation({
    mutationFn: () => sendInstallmentReminders(organizationId),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: summary('Cuotas'),
  });

  return (
    <div className="space-y-4">
      <QueryState query={status}>
        {(s) => {
          const [label, tone] = STATE[s.state];
          return (
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    Avisos por WhatsApp
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Solo reciben avisos los clientes que lo aceptaron y tienen
                    teléfono. Elige qué avisos enviar en la pestaña Tienda.
                  </p>
                </div>
                {s.configured ? <Badge tone={tone}>{label}</Badge> : null}
              </div>
              {!s.configured ? (
                <p className="text-sm text-muted-foreground">
                  El servicio de WhatsApp no está conectado a este servidor.
                  Configura WHATSAPP_URL y WHATSAPP_API_KEY en el backend (ver
                  la carpeta whatssap).
                </p>
              ) : (
                <>
                  {s.state === 'qr' && s.qr ? (
                    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border p-4">
                      {/* eslint-disable-next-line @next/next/no-img-element -- data URL generada por el servicio */}
                      <img
                        src={s.qr}
                        alt="Código QR para vincular WhatsApp"
                        width={200}
                        height={200}
                        className="rounded bg-white"
                      />
                      <ol className="list-decimal space-y-1 pl-5 text-sm">
                        <li>Abre WhatsApp en el celular de la tienda.</li>
                        <li>
                          Toca Ajustes → Dispositivos vinculados → Vincular un
                          dispositivo.
                        </li>
                        <li>Escanea este código. Se renueva solo.</li>
                      </ol>
                    </div>
                  ) : null}
                  {s.state === 'stopped' || s.state === 'unreachable' ? (
                    <div>
                      <Button
                        onClick={() => link.mutate()}
                        disabled={link.isPending}
                      >
                        {link.isPending ? 'Preparando…' : 'Vincular WhatsApp'}
                      </Button>
                    </div>
                  ) : null}
                  {s.connected ? (
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span>
                        Número vinculado: <strong>{s.phone ?? '—'}</strong>
                      </span>
                      {confirmUnlink ? (
                        <>
                          <span className="text-muted-foreground">
                            ¿Desvincular? No se enviarán avisos hasta escanear
                            otro QR.
                          </span>
                          <Button
                            variant="outline"
                            onClick={() => {
                              unlink.mutate();
                              setConfirmUnlink(false);
                            }}
                            disabled={unlink.isPending}
                          >
                            Sí, desvincular
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => setConfirmUnlink(false)}
                          >
                            Cancelar
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          onClick={() => setConfirmUnlink(true)}
                        >
                          Desvincular
                        </Button>
                      )}
                    </div>
                  ) : null}
                  <ul className="text-sm">
                    <li>
                      Pedido en camino:{' '}
                      <strong>
                        {s.orderUpdates ? 'encendido' : 'apagado'}
                      </strong>
                    </li>
                    <li>
                      Recordatorio de deuda:{' '}
                      <strong>
                        {s.debtReminders ? 'encendido' : 'apagado'}
                      </strong>
                    </li>
                    <li>
                      Boleta por WhatsApp:{' '}
                      <strong>{s.receipts ? 'encendido' : 'apagado'}</strong>
                    </li>
                    <li>
                      Avisos al dueño:{' '}
                      <strong>{s.ownerAlerts ? 'encendido' : 'apagado'}</strong>
                    </li>
                    {s.usage ? (
                      <li>
                        Enviados hoy: <strong>{s.usage.sentToday}</strong> de{' '}
                        {s.usage.dailyLimit}
                      </li>
                    ) : null}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      onClick={() => remind.mutate()}
                      disabled={
                        remind.isPending || !s.connected || !s.debtReminders
                      }
                    >
                      {remind.isPending
                        ? 'Enviando…'
                        : 'Recordar deudas a clientes'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => installments.mutate()}
                      disabled={
                        installments.isPending ||
                        !s.connected ||
                        !s.debtReminders
                      }
                    >
                      Recordar cuotas
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => birthdays.mutate()}
                      disabled={birthdays.isPending || !s.connected}
                    >
                      Saludar cumpleaños de hoy
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      Máximo 50 por envío; a cada cliente se le recuerda una vez
                      por semana.
                    </span>
                  </div>
                </>
              )}
            </Card>
          );
        }}
      </QueryState>

      <QueryState query={history}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aún no se envió ningún aviso.
            </p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Fecha</TH>
                  <TH>Cliente</TH>
                  <TH>Aviso</TH>
                  <TH>Resultado</TH>
                </TR>
              </THead>
              <tbody>
                {items.map((n) => (
                  <TR key={n.id}>
                    <TD>{new Date(n.createdAt).toLocaleString('es-PE')}</TD>
                    <TD>{n.customerName}</TD>
                    <TD>{KIND[n.kind]}</TD>
                    <TD>
                      {n.status === 'SENT' ? (
                        <Badge tone="success">Enviado</Badge>
                      ) : (
                        <Badge tone="danger">{n.error ?? 'Falló'}</Badge>
                      )}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          )
        }
      </QueryState>
    </div>
  );
}
