/** AAAA-MM-DD → dd/mm/aaaa, sin pasar por zonas horarias. */
export const dayLabel = (day: string) => day.split('-').reverse().join('/');

/** Texto corto para un vencimiento frente a hoy: «venció hace 3 días», «vence hoy», «vence en 5 días». */
export function dueText(dueOn: string, today: string): string {
  const days = Math.round(
    (Date.parse(`${dueOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
  const n = (d: number) => `${d} ${d === 1 ? 'día' : 'días'}`;
  if (days < 0) return `venció hace ${n(-days)}`;
  if (days === 0) return 'vence hoy';
  return `vence en ${n(days)}`;
}
