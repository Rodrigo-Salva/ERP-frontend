'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { ProductThumb } from '@/components/shared/product-thumb';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlays/dialog';
import { api } from '@/lib/api/client';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { productsPrefix } from '../api';
import type { Product } from '../types';

const SIDE = 320;
/** El servidor acepta hasta 100 000 caracteres en base64. */
const LIMIT = 95_000;

/** Reduce la foto en el navegador: lo que llega al servidor pesa unos pocos KB. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar la foto');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    const data = url.slice(url.indexOf(',') + 1);
    if (data.length <= LIMIT) return data;
  }
  throw new Error('La foto es demasiado detallada. Prueba con otra.');
}

export function PhotoDialog({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={product !== null}
      onClose={onClose}
      title={product ? `Foto de ${product.name}` : 'Foto'}
      description="Se reduce sola para que el sistema siga rápido."
      className="w-[min(92vw,26rem)]"
    >
      {product ? (
        <Body key={product.id} product={product} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function Body({ product, onClose }: { product: Product; onClose: () => void }) {
  const { organizationId } = useOrganization();
  const [error, setError] = useState('');
  const base = `/organizations/${organizationId}/products/${product.id}/image`;
  const refresh = [
    productsPrefix(organizationId),
    ['organizations', organizationId, 'variant-search'],
  ];

  const upload = useApiMutation({
    mutationFn: async (file: File) =>
      api.post<unknown>(base, {
        body: { contentType: 'image/jpeg', data: await shrink(file) },
      }),
    invalidate: refresh,
    successMessage: 'Foto guardada',
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.post<unknown>(`${base}/remove`, { body: {} }),
    invalidate: refresh,
    successMessage: 'Foto quitada',
    onSuccess: onClose,
  });
  const busy = upload.isPending || remove.isPending;

  return (
    <div className="space-y-4">
      <ProductThumb
        productId={product.id}
        version={product.imageUpdatedAt}
        className="mx-auto size-40 rounded-xl"
      />
      <label className="block space-y-1.5 text-sm font-medium">
        Elegir una foto
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          className="block w-full text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            setError('');
            if (file)
              upload.mutate(file, { onError: (e) => setError(e.message) });
          }}
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        {product.imageUpdatedAt ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => remove.mutate()}
          >
            Quitar foto
          </Button>
        ) : null}
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cerrar
        </Button>
      </div>
    </div>
  );
}
