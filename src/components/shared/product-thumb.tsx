'use client';

import { Package } from 'lucide-react';
import { useOrganization } from '@/components/providers/organization-context';
import { cn } from '@/lib/utils';

/** Foto del producto, o un ícono si todavía no tiene. La versión renueva la caché. */
export function ProductThumb({
  productId,
  version,
  className,
}: {
  productId: string;
  /** `imageUpdatedAt` del producto; sin él no hay foto que pedir. */
  version?: string | null;
  className?: string;
}) {
  const { organizationId } = useOrganization();
  const box = cn(
    'grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/7 text-primary',
    className,
  );
  return version ? (
    <span aria-hidden className={box}>
      {/* La foto es chica y viene del propio servidor: no necesita el optimizador. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/bff/organizations/${organizationId}/products/${productId}/image?v=${encodeURIComponent(version)}`}
        alt=""
        loading="lazy"
        className="size-full object-cover"
      />
    </span>
  ) : (
    <span aria-hidden className={box}>
      <Package className="size-4" />
    </span>
  );
}
