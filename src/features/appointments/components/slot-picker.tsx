'use client';

import { useQuery } from '@tanstack/react-query';
import { useOrganization } from '@/components/providers/organization-context';
import { QueryState } from '@/components/ui/data/query-state';
import { cn } from '@/lib/utils';
import { fetchSlots, slotsKey, type SlotParams } from '../api';

/** Horarios libres de un profesional para un servicio y día; el elegido se resalta. */
export function SlotPicker({
  params,
  value,
  onChange,
}: {
  params: SlotParams | null;
  value: string;
  onChange: (startsAt: string) => void;
}) {
  const { organizationId } = useOrganization();
  const query = useQuery({
    queryKey: slotsKey(organizationId, params),
    queryFn: ({ signal }) => fetchSlots(organizationId, params!, signal),
    enabled: params !== null,
  });
  if (params === null)
    return (
      <p className="text-sm text-muted-foreground">
        Elige profesional, servicio y día para ver los horarios libres.
      </p>
    );
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.slots.length === 0}
      empty={
        <p className="text-sm text-muted-foreground">
          No hay horarios libres ese día. Prueba con otro día u otro
          profesional.
        </p>
      }
    >
      {({ slots }) => (
        <div
          role="radiogroup"
          aria-label="Horarios libres"
          className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto"
        >
          {slots.map((s) => (
            <button
              key={s.startsAt}
              type="button"
              role="radio"
              aria-checked={s.startsAt === value}
              onClick={() => onChange(s.startsAt)}
              className={cn(
                'rounded-md border px-2.5 py-1 text-sm',
                s.startsAt === value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border hover:bg-muted',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </QueryState>
  );
}
