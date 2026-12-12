'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  backupUrl,
  createBackup,
  fetchBackups,
  settingsKey,
  settingsPrefix,
} from '../api';

const size = (bytes: number) =>
  bytes > 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Copias de seguridad de toda la base: crear, listar y descargar. Restaurar es manual. */
export function BackupsPanel() {
  const { organizationId } = useOrganization();
  const query = useQuery({
    queryKey: settingsKey(organizationId, 'backups'),
    queryFn: ({ signal }) => fetchBackups(organizationId, signal),
  });
  const create = useApiMutation({
    mutationFn: () => createBackup(organizationId),
    invalidate: [settingsPrefix(organizationId)],
    successMessage: 'Respaldo creado',
  });
  return (
    <QueryState query={query}>
      {(data) =>
        !data.enabled ? (
          <EmptyBlock
            title="Respaldos desactivados"
            description="Actívalos con BACKUP_UI_ENABLED=true en el servidor (solo con una tienda en la base)."
          />
        ) : (
          <div className="max-w-2xl space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Copias de seguridad</h2>
                <p className="text-sm text-muted-foreground">
                  Guarda una copia de toda la información. Para restaurar usa el
                  comando de servidor; así no se pisan datos con la tienda
                  abierta.
                </p>
              </div>
              <Button
                onClick={() => create.mutate()}
                disabled={create.isPending}
              >
                {create.isPending ? 'Creando…' : 'Crear respaldo'}
              </Button>
            </div>
            {data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aún no hay respaldos.
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.items.map((file) => (
                  <li
                    key={file.name}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <span>
                      {new Date(file.createdAt).toLocaleString('es-PE')} ·{' '}
                      {size(file.size)}
                    </span>
                    <a
                      className="text-primary underline"
                      href={backupUrl(organizationId, file.name)}
                      download={file.name}
                    >
                      Descargar
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      }
    </QueryState>
  );
}
