'use client';

import {
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { api } from '@/lib/api/client';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/data/query-state';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  disableTwoFactor,
  enableTwoFactor,
  fetchTwoFactor,
  setupTwoFactor,
} from '../api';

const KEY = ['me', 'two-factor'] as const;

/** Verificación en dos pasos de la cuenta con app de autenticación y códigos de rescate. */
export function SecurityPanel() {
  const status = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => fetchTwoFactor(signal),
  });
  const { isManager } = useOrganization();
  return (
    <div className="space-y-4">
      {isManager ? <ApprovalPinCard /> : null}
      <TwoFactorCard status={status} />
    </div>
  );
}

/** PIN con el que un encargado autoriza lo que un cajero no puede hacer solo. */
function ApprovalPinCard() {
  const { organizationId } = useOrganization();
  const queryClient = useQueryClient();
  const key = ['organizations', organizationId, 'approval-pin'] as const;
  const [pin, setPin] = useState('');
  const state = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api.get<{ configured: boolean }>(
        `/organizations/${organizationId}/approval-pin`,
        { signal },
      ),
  });
  const base = `/organizations/${organizationId}/approval-pin`;
  const save = useApiMutation({
    mutationFn: () => api.post<unknown>(base, { body: { pin } }),
    successMessage: 'PIN guardado',
    onSuccess: () => {
      setPin('');
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const clear = useApiMutation({
    mutationFn: () => api.post<unknown>(`${base}/clear`, { body: {} }),
    successMessage: 'PIN quitado',
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
  return (
    <Card className="max-w-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">PIN de encargado</h2>
          <p className="text-sm text-muted-foreground">
            Con este PIN autorizas en el momento un descuento mayor al
            permitido, una devolución o una anulación que un cajero no puede
            hacer solo. Son de 4 a 8 números; no lo compartas.
          </p>
        </div>
        <Badge tone={state.data?.configured ? 'success' : 'neutral'}>
          {state.data?.configured ? 'Definido' : 'Sin definir'}
        </Badge>
      </div>
      <FormField id="sec-pin" label="Nuevo PIN">
        <Input
          id="sec-pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(e) =>
            setPin(e.target.value.replace(/\D/g, '').slice(0, 8))
          }
        />
      </FormField>
      <div className="flex gap-2">
        <Button
          onClick={() => save.mutate()}
          disabled={!/^\d{4,8}$/.test(pin) || save.isPending}
        >
          Guardar PIN
        </Button>
        {state.data?.configured ? (
          <Button
            variant="outline"
            onClick={() => clear.mutate()}
            disabled={clear.isPending}
          >
            Quitar PIN
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function TwoFactorCard({
  status,
}: {
  status: UseQueryResult<Awaited<ReturnType<typeof fetchTwoFactor>>>;
}) {
  return (
    <QueryState query={status}>
      {(s) => (
        <Card className="max-w-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                Verificación en dos pasos
              </h2>
              <p className="text-sm text-muted-foreground">
                Además de tu contraseña, se pide un código de 6 dígitos de una
                app como Google Authenticator. Protege tu cuenta aunque alguien
                conozca tu contraseña.
              </p>
            </div>
            <Badge tone={s.enabled ? 'success' : 'neutral'}>
              {s.enabled ? 'Activada' : 'Desactivada'}
            </Badge>
          </div>
          {!s.available ? (
            <p className="text-sm text-muted-foreground">
              El servidor no la tiene habilitada. Define TOTP_KEY (32 caracteres
              o más) en el backend para poder activarla.
            </p>
          ) : s.enabled ? (
            <Disable left={s.recoveryCodesLeft} />
          ) : (
            <Enable />
          )}
        </Card>
      )}
    </QueryState>
  );
}

function Enable() {
  const client = useQueryClient();
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);

  const setup = useApiMutation({
    mutationFn: setupTwoFactor,
    onSuccess: async (data) => {
      setSecret(data.secret);
      setQr(await QRCode.toDataURL(data.otpauthUrl, { margin: 1, width: 200 }));
    },
  });
  const enable = useApiMutation({
    mutationFn: () => enableTwoFactor(code.trim()),
    successMessage: 'Verificación en dos pasos activada',
    onSuccess: (data) => setCodes(data.recoveryCodes),
  });

  if (codes)
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium">
          Guarda estos códigos de rescate en un lugar seguro. Cada uno sirve una
          sola vez si pierdes tu teléfono. No se volverán a mostrar.
        </p>
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-3 font-mono text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Button
          onClick={() => void client.invalidateQueries({ queryKey: KEY })}
        >
          Ya los guardé
        </Button>
      </div>
    );

  if (!qr)
    return (
      <Button onClick={() => setup.mutate()} disabled={setup.isPending}>
        {setup.isPending ? 'Preparando…' : 'Activar'}
      </Button>
    );

  return (
    <div className="space-y-3">
      <p className="text-sm">
        1. Escanea este código con tu app de autenticación.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen generada en el navegador */}
      <img
        src={qr}
        alt="Código QR para tu app de autenticación"
        width={200}
        height={200}
        className="rounded-lg border border-border bg-white"
      />
      <p className="text-xs text-muted-foreground">
        ¿No puedes escanear? Escribe esta clave a mano:{' '}
        <span className="font-mono">{secret}</span>
      </p>
      <p className="text-sm">2. Escribe el código de 6 dígitos que muestra.</p>
      <div className="flex items-end gap-2">
        <FormField id="tf-code" label="Código">
          <Input
            id="tf-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="w-32"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
        <Button
          onClick={() => enable.mutate()}
          disabled={enable.isPending || code.trim().length !== 6}
        >
          Confirmar y activar
        </Button>
      </div>
    </div>
  );
}

function Disable({ left }: { left: number }) {
  const client = useQueryClient();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const disable = useApiMutation({
    mutationFn: () => disableTwoFactor(password, code.trim()),
    successMessage: 'Verificación en dos pasos desactivada',
    onSuccess: () => void client.invalidateQueries({ queryKey: KEY }),
  });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Te quedan {left} código(s) de rescate. Para desactivarla, confirma tu
        contraseña y un código vigente (o uno de rescate).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id="tf-password" label="Contraseña">
          <Input
            id="tf-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
        <FormField id="tf-off-code" label="Código">
          <Input
            id="tf-off-code"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
      </div>
      <Button
        variant="outline"
        onClick={() => disable.mutate()}
        disabled={disable.isPending || !password || code.trim().length < 6}
      >
        Desactivar
      </Button>
    </div>
  );
}
