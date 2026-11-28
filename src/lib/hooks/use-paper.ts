import { useState } from 'react';

export type Paper = '80' | '58' | 'sheet';
const PAPER_KEY = 'tendio:receipt-paper';

export const PAPER_OPTIONS: Array<{ value: Paper; label: string }> = [
  { value: '80', label: 'Ticket 80 mm' },
  { value: '58', label: 'Ticket 58 mm' },
  { value: 'sheet', label: 'Hoja normal' },
];

/** El ancho del papel depende de la impresora de este equipo: se recuerda aquí. */
export function usePaper() {
  const [paper, setPaper] = useState<Paper>(() => {
    try {
      const saved = localStorage.getItem(PAPER_KEY);
      return saved === '58' || saved === 'sheet' ? saved : '80';
    } catch {
      return '80';
    }
  });
  function save(next: Paper) {
    setPaper(next);
    try {
      localStorage.setItem(PAPER_KEY, next);
    } catch {
      // Sin almacenamiento solo se pierde la preferencia.
    }
  }
  return [paper, save] as const;
}
