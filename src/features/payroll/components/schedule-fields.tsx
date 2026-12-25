'use client';

import type { UseFormReturn } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/forms/input';
import { WEEKDAYS, type Schedule } from '../schedule';

type FormWithSchedule = UseFormReturn<{ schedule: Schedule }>;

/** Entrada y salida de cada día de la semana; los días en blanco son de descanso. */
export function ScheduleFields({
  form,
  error,
}: {
  form: UseFormReturn<never>;
  error?: string;
}) {
  const f = form as unknown as FormWithSchedule;
  const copyMonday = () => {
    const monday = f.getValues('schedule.1');
    for (const { day } of WEEKDAYS)
      if (day !== 1)
        f.setValue(`schedule.${day}`, { ...monday }, { shouldDirty: true });
  };
  return (
    <fieldset className="space-y-2 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">Horario de trabajo</legend>
      <p className="text-xs text-muted-foreground">
        Hora de entrada y de salida (HH:MM). Deja un día en blanco si descansa.
        La salida sirve para contar las horas extra.
      </p>
      {WEEKDAYS.map(({ day, label }) => (
        <div
          key={day}
          className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2"
        >
          <span className="text-sm capitalize">{label}</span>
          <Input
            aria-label={`Entrada ${label}`}
            placeholder="08:00"
            {...f.register(`schedule.${day}.start`)}
          />
          <Input
            aria-label={`Salida ${label}`}
            placeholder="17:00"
            {...f.register(`schedule.${day}.end`)}
          />
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={copyMonday}>
        Copiar el lunes a toda la semana
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
