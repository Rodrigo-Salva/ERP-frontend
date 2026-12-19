import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Avisos por WhatsApp: los interruptores se guardan, el cliente da su permiso y, sin el
 * servicio conectado al servidor, el panel lo dice claro en vez de fallar.
 */
const unique = Date.now().toString(36);

test('permiso del cliente, interruptores de la tienda y panel de WhatsApp', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño WhatsApp');
  await page.getByLabel('Correo').fill(`wa-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill('clave-e2e-solo-pruebas-2026');
  await page.getByLabel('Nombre de la tienda').fill(`Tienda WA ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const organizationId = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  // Un cliente que acepta los avisos; al reabrirlo sigue marcado.
  await page.goto(`/${organizationId}/customers`);
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  await page.getByLabel('Nombre').fill('Rosa WhatsApp');
  await page.getByLabel('Teléfono').fill('999111222');
  await page.getByRole('checkbox', { name: /autoriza/ }).check();
  await page.getByRole('checkbox', { name: /avisos por WhatsApp/ }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: /Rosa WhatsApp/ })).toBeVisible();
  await page
    .getByRole('row', { name: /Rosa WhatsApp/ })
    .getByRole('button', { name: /Editar/ })
    .click();
  await expect(
    page.getByRole('checkbox', { name: /avisos por WhatsApp/ }),
  ).toBeChecked();
  await page.keyboard.press('Escape');

  // Los interruptores de la tienda se guardan.
  await page.goto(`/${organizationId}/settings`);
  await page.getByRole('checkbox', { name: /va en camino/ }).check();
  await page.getByRole('checkbox', { name: /recordatorios de deuda/ }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Configuración guardada')).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('checkbox', { name: /va en camino/ }),
  ).toBeChecked();

  // Sin servicio configurado en este servidor, el panel lo explica.
  await page.getByRole('tab', { name: 'WhatsApp' }).click();
  await expect(
    page.getByText(/no está conectado a este servidor/),
  ).toBeVisible();
  await expect(page.getByText('Aún no se envió ningún aviso.')).toBeVisible();
});
