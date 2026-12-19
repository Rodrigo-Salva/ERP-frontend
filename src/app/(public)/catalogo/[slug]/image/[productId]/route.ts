import { backendFetch } from '@/server/backend';

const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** Entrega la imagen de un producto del catálogo público, solo si el backend la entrega. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> },
) {
  const { slug, productId } = await params;
  if (!SLUG.test(slug) || !UUID.test(productId))
    return new Response(null, { status: 404 });
  const upstream = await backendFetch(
    `/public/catalog/${slug}/image/${productId}`,
  ).catch(() => null);
  const type = upstream?.headers.get('content-type')?.split(';')[0] ?? '';
  if (!upstream?.ok || !IMAGE_TYPES.includes(type))
    return new Response(null, { status: 404 });
  return new Response(upstream.body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
