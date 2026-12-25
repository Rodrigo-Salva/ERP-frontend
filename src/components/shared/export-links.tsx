import { Download, FileSpreadsheet } from 'lucide-react';

/** Descarga de un reporte en Excel y CSV: el navegador baja el archivo con la cookie de sesión. */
export function ExportLinks({
  label,
  xlsx,
  csv,
}: {
  /** Qué se descarga, para el lector de pantalla: «Citas de diciembre». */
  label: string;
  xlsx: string;
  csv: string;
}) {
  const link =
    'inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted';
  return (
    <div className="flex gap-2">
      <a href={xlsx} aria-label={`${label} en Excel`} className={link}>
        <FileSpreadsheet aria-hidden className="size-4" />
        Excel
      </a>
      <a href={csv} aria-label={`${label} en CSV`} className={link}>
        <Download aria-hidden className="size-4" />
        CSV
      </a>
    </div>
  );
}
