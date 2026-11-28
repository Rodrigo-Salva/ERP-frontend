'use client';

import JsBarcode from 'jsbarcode';
import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Printable } from '@/components/shared/printable';
import { VariantPicker } from '@/components/shared/variant-picker';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/forms/input';
import { Dialog } from '@/components/ui/overlays/dialog';
import { useToast } from '@/components/ui/overlays/toast';

interface Label {
  code: string;
  name: string;
  price: string;
  copies: string;
}

/** Tope por artículo: evita imprimir cientos de etiquetas por un número mal escrito. */
const MAX_COPIES = 100;
const copiesOf = (text: string) =>
  /^\d+$/.test(text) ? Math.min(Number(text), MAX_COPIES) : 0;

function Barcode({ code }: { code: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svg.current) return;
    try {
      JsBarcode(svg.current, code, {
        format: 'CODE128',
        width: 1.6,
        height: 40,
        fontSize: 13,
        margin: 4,
      });
    } catch {
      // Un código con tildes u otros signos no cabe en CODE128: se muestra como texto.
      svg.current.replaceWith(document.createTextNode(code));
    }
  }, [code]);
  return <svg ref={svg} role="img" aria-label={`Código ${code}`} />;
}

function Sheet({ labels, showPrice }: { labels: Label[]; showPrice: boolean }) {
  const { money } = useOrganization();
  return (
    <div className="labels">
      {labels.flatMap((label) =>
        Array.from({ length: copiesOf(label.copies) }, (_, i) => (
          <div key={`${label.code}-${i}`} className="label">
            <p className="text-xs font-medium">{label.name}</p>
            <Barcode code={label.code} />
            {showPrice ? (
              <p className="text-sm font-semibold">{money(label.price)}</p>
            ) : null}
          </div>
        )),
      )}
    </div>
  );
}

export function LabelsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Etiquetas con código">
      {open ? <Body /> : null}
    </Dialog>
  );
}

function Body() {
  const toast = useToast();
  const [labels, setLabels] = useState<Label[]>([]);
  const [showPrice, setShowPrice] = useState(true);
  const total = labels.reduce((sum, l) => sum + copiesOf(l.copies), 0);

  const picker = (
    <VariantPicker
      withPresentations
      placeholder="Busca el artículo a etiquetar"
      onPick={(v) => {
        const code = v.code;
        if (!code) {
          toast.error('Esa presentación no tiene código de barras');
          return;
        }
        setLabels((current) =>
          current.some((l) => l.code === code)
            ? current
            : [
                ...current,
                { code, name: v.label, price: v.price, copies: '1' },
              ],
        );
      }}
    />
  );

  return (
    <div className="space-y-4">
      {picker}
      {labels.length ? (
        <>
          <ul className="divide-y divide-border">
            {labels.map((label) => (
              <li key={label.code} className="flex items-center gap-2 py-2">
                <span className="mr-auto text-sm">{label.name}</span>
                <Input
                  aria-label={`Etiquetas de ${label.name}`}
                  inputMode="numeric"
                  value={label.copies}
                  className="w-20 text-right"
                  onChange={(e) =>
                    setLabels(
                      labels.map((l) =>
                        l.code === label.code
                          ? { ...l, copies: e.target.value }
                          : l,
                      ),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Quitar ${label.name}`}
                  onClick={() =>
                    setLabels(labels.filter((l) => l.code !== label.code))
                  }
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showPrice}
              onChange={(e) => setShowPrice(e.target.checked)}
            />
            Incluir el precio
          </label>
          <p role="status" className="text-sm text-muted-foreground">
            {total} etiquetas
          </p>
          <Printable copy={<Sheet labels={labels} showPrice={showPrice} />}>
            <div className="max-h-64 overflow-y-auto rounded-md border border-border bg-white p-2 text-black">
              <Sheet labels={labels} showPrice={showPrice} />
            </div>
          </Printable>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Se imprime el código de barras del artículo o, si no tiene, su SKU. El
          lector reconoce cualquiera de los dos al vender.
        </p>
      )}
    </div>
  );
}
