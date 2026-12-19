import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';
import { createHmac } from 'node:crypto';

/** Código de 6 dígitos (RFC 6238) calculado como lo haría la app de autenticación. */
function totp(secret: string, offsetSteps = 0): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secret) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(
    BigInt(Math.floor(Date.now() / 30_000) + offsetSteps),
  );
  const hmac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 15;
  const binary =
    ((hmac[offset]! & 127) << 24) |
    (hmac[offset + 1]! << 16) |
    (hmac[offset + 2]! << 8) |
    hmac[offset + 3]!;
  return String(binary % 1_000_000).padStart(6, '0');
}

const unique = Date.now().toString(36);
const email = `dospasos-${unique}@example.test`;
const password = 'clave-e2e-solo-pruebas-2026';

test('activar los dos pasos desde Seguridad y usarlos al iniciar sesión', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña Segura');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Segura ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const organizationId = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  await page.goto(`/${organizationId}/settings`);
  await page.getByRole('tab', { name: 'Seguridad' }).click();
  await expect(page.getByText('Desactivada', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Activar' }).click();
  await expect(page.getByAltText(/Código QR/)).toBeVisible();
  const secret = (await page.locator('span.font-mono').first().textContent())!;
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);

  await page.getByLabel('Código').fill('000000');
  await page.getByRole('button', { name: 'Confirmar y activar' }).click();
  await expect(page.getByText('Código incorrecto')).toBeVisible();

  await page.getByLabel('Código').fill(totp(secret));
  await page.getByRole('button', { name: 'Confirmar y activar' }).click();
  await expect(page.getByText(/códigos de rescate/)).toBeVisible();
  const rescue = (await page.locator('ul.font-mono li').allTextContents())[0]!;
  expect(rescue).toMatch(/^[0-9A-F]{10}$/);
  await page.getByRole('button', { name: 'Ya los guardé' }).click();
  await expect(page.getByText('Activada', { exact: true })).toBeVisible();

  // Una sesión nueva: la contraseña sola ya no basta.
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByLabel('Código de verificación')).toBeVisible();
  await page.getByLabel('Código de verificación').fill('000000');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(
    page.getByText('Código de verificación incorrecto.'),
  ).toBeVisible();

  // Un código de rescate entra una sola vez.
  await page.getByLabel('Código de verificación').fill(rescue);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
