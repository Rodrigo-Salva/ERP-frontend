import { backendFetch } from '@/server/backend';

const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const MAX_BODY = 8_000;

/** Reenvía el pedido de un visitante al backend (que fija precios y valida todo). */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  if (!SLUG.test(slug))
    return Response.json({ message: 'No encontrado' }, { status: 404 });
  // Solo desde esta misma página: evita que otro sitio envíe pedidos en nombre del visitante.
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host)
    return Response.json({ message: 'Origen no permitido' }, { status: 403 });
  const text = await request.text();
  if (text.length > MAX_BODY)
    return Response.json(
      { message: 'Pedido demasiado grande' },
      { status: 413 },
    );
  const upstream = await backendFetch(`/public/catalog/${slug}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: text,
  }).catch(() => null);
  if (!upstream)
    return Response.json(
      { message: 'No pudimos enviar el pedido. Intenta de nuevo.' },
      { status: 502 },
    );
  const data = (await upstream.json().catch(() => ({}))) as {
    message?: unknown;
  };
  const message = Array.isArray(data.message)
    ? data.message.join('. ')
    : typeof data.message === 'string'
      ? data.message
      : undefined;
  return Response.json(
    upstream.ok ? data : { message: message ?? 'No se pudo enviar el pedido' },
    { status: upstream.status },
  );
}
