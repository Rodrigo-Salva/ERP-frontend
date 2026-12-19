import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Catálogo público: apagado por defecto, se enciende desde Configuración y se abre sin
 * iniciar sesión.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('el catálogo público se enciende en Configuración y se abre sin sesión', async ({
  page,
  browser,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña Catálogo');
  await page.getByLabel('Correo').fill(`catalogo-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Bodega ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const organizationId = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  const slug = `bodega-${unique}`;
  const visitor = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  const anonymous = await visitor.newPage();

  // Apagado: nadie lo ve.
  expect((await anonymous.goto(`/catalogo/${slug}`))?.status()).toBe(404);

  await page.goto(`/${organizationId}/settings`);
  await page.getByLabel('Dirección del catálogo').fill(slug);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Configuración guardada')).toBeVisible();

  // Encendido: se abre sin iniciar sesión.
  const response = await anonymous.goto(`/catalogo/${slug}`);
  expect(response?.status()).toBe(200);
  await expect(
    anonymous.getByRole('heading', { name: `Bodega ${unique}` }),
  ).toBeVisible();

  // Un producto con stock aparece en el catálogo y se puede pedir sin cuenta.
  const warehouses = (await (
    await page.request.get(
      `/api/bff/organizations/${organizationId}/warehouses`,
    )
  ).json()) as { items: Array<{ id: string }> };
  const imported = await page.request.post(
    `/api/bff/organizations/${organizationId}/products/import`,
    {
      headers: {
        'Idempotency-Key': `e2e-${unique}-import`,
        Origin: 'http://localhost:5174',
      },
      data: {
        warehouseId: warehouses.items[0]!.id,
        rows: [
          {
            name: 'Galleta de prueba',
            sku: `GAL-${unique}`.toUpperCase(),
            cost: '1.00',
            price: '2.50',
            initialStock: '20',
          },
        ],
      },
    },
  );
  expect(imported.ok(), await imported.text()).toBe(true);
  await anonymous.goto(`/catalogo/${slug}`);
  await expect(anonymous.getByText('Galleta de prueba')).toBeVisible();
  await anonymous
    .getByRole('button', { name: /Agregar uno de Galleta/ })
    .click();
  await anonymous
    .getByRole('button', { name: /Agregar uno de Galleta/ })
    .click();
  await expect(anonymous.getByText(/Tu pedido: 1 producto\(s\)/)).toBeVisible();
  await anonymous.getByLabel('Tu nombre').fill('Visita E2E');
  await anonymous.getByLabel(/Tu WhatsApp/).fill('999111222');
  await anonymous.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(anonymous.getByText('¡Pedido enviado!')).toBeVisible();

  // La tienda lo ve en su bandeja y lo acepta.
  await page.goto(`/${organizationId}/sales`);
  await page.getByRole('button', { name: 'Abrir caja' }).first().click();
  await page.getByRole('combobox', { name: 'Punto de caja' }).click();
  await page.getByRole('option').nth(1).click();
  await page.getByLabel('Fondo inicial').fill('10.00');
  await page.getByRole('button', { name: 'Abrir caja' }).last().click();
  await page.getByRole('button', { name: 'Pedidos del catálogo' }).click();
  const web = page.getByRole('dialog', { name: 'Pedidos del catálogo' });
  await expect(web.getByText('Visita E2E')).toBeVisible();
  await web.getByRole('button', { name: 'Aceptar' }).click();
  await expect(web.getByText('Aceptado')).toBeVisible();

  // Una dirección que no existe responde 404, sin pedir sesión.
  expect(
    (await anonymous.goto('/catalogo/no-existe-esta-tienda'))?.status(),
  ).toBe(404);
  await visitor.close();
});
