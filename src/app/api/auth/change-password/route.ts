import { NextResponse, type NextRequest } from 'next/server';
import { changePasswordSchema } from '@/lib/schemas/auth';
import { backendFetch } from '@/server/backend';
import { isTrustedRequest } from '@/server/bff-policy';
import { serverEnv } from '@/server/env';
import { clearSessionToken, getSessionToken } from '@/server/session';

const NO_STORE = { 'cache-control': 'no-store' };

function fail(status: number, message: string): NextResponse {
  return NextResponse.json(
    { statusCode: status, message },
    { status, headers: NO_STORE },
  );
}

/** Cambia la contraseña del usuario de la sesión; la cookie actual sigue siendo válida. */
export async function POST(request: NextRequest) {
  if (
    !isTrustedRequest(request.method, request.headers, serverEnv().APP_ORIGIN)
  )
    return fail(403, 'Origen no permitido');

  const parsed = changePasswordSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return fail(400, 'Revisa los datos ingresados.');

  const token = await getSessionToken();
  if (!token) return fail(401, 'Tu sesión terminó. Inicia sesión de nuevo.');

  let upstream: Response;
  try {
    upstream = await backendFetch('/me/password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.data),
      token,
    });
  } catch {
    return fail(502, 'No se pudo contactar con el servidor.');
  }

  if (upstream.status === 401) {
    await clearSessionToken();
    return fail(401, 'Tu sesión terminó. Inicia sesión de nuevo.');
  }
  if (upstream.status === 429)
    return fail(429, 'Demasiados intentos. Espera un minuto.');
  if (upstream.status === 400) {
    const body = (await upstream.json().catch(() => null)) as {
      message?: unknown;
    } | null;
    return fail(
      400,
      typeof body?.message === 'string'
        ? body.message
        : 'Revisa los datos ingresados.',
    );
  }
  if (!upstream.ok)
    return fail(502, 'No se pudo cambiar la contraseña. Inténtalo más tarde.');

  return new NextResponse(null, { status: 204, headers: NO_STORE });
}
