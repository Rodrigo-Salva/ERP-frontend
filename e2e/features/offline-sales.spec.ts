import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Venta sin conexión: con el punto de venta abierto se corta Internet, se cobra, la venta
 * queda guardada en el equipo y se envía sola al volver la conexión.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('cobrar sin conexión y sincronizar al volver Internet', async ({
  page,
  context,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña Offline');
  await page.getByLabel('Correo').fill(`offline-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Bodega ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const organizationId = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${organizationId}`;

  const warehouses = (await (
    await page.request.get(`${api}/warehouses`)
  ).json()) as {
    items: Array<{ id: string }>;
  };
  const imported = await page.request.post(`${api}/products/import`, {
    headers: {
      'Idempotency-Key': `e2e-${unique}-offline-import`,
      Origin: 'http://localhost:5174',
    },
    data: {
      warehouseId: warehouses.items[0]!.id,
      rows: [
        {
          name: 'Cuaderno offline',
          sku: `CUA-${unique}`.toUpperCase(),
          cost: '1.00',
          price: '5.00',
          initialStock: '20',
        },
      ],
    },
  });
  expect(imported.ok(), await imported.text()).toBe(true);

  await page.goto(`/${organizationId}/sales`);
  await page.getByRole('button', { name: 'Abrir caja' }).first().click();
  await page.getByRole('combobox', { name: 'Punto de caja' }).click();
  await page.getByRole('option').nth(1).click();
  await page.getByLabel('Fondo inicial').fill('10.00');
  await page.getByRole('button', { name: 'Abrir caja' }).last().click();
  await expect(
    page.getByRole('heading', { name: 'Punto de venta' }),
  ).toBeVisible();

  // Con conexión se guarda una copia del catálogo en el equipo.
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some((k) =>
          k.startsWith('tendio:offline-catalog:'),
        ),
      ),
    )
    .toBe(true);

  // Se corta Internet: el aviso aparece y la búsqueda usa la copia local.
  await context.setOffline(true);
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await page.getByLabel('Buscar artículo').fill('cuaderno');
  await page.getByRole('button', { name: /Cuaderno offline/ }).click();
  await page.getByRole('button', { name: 'Cobrar' }).click();

  const dialog = page.getByRole('dialog', { name: 'Cobrar sin conexión' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Total estimado: .*5/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Guardar venta' }).click();
  await expect(
    page.getByRole('button', { name: /Ventas sin enviar \(1\)/ }),
  ).toBeVisible();

  // Vuelve Internet: la venta se envía sola y desaparece de la cola.
  await context.setOffline(false);
  await expect(page.getByText(/Se envió 1 venta pendiente/)).toBeVisible({
    timeout: 45_000,
  });
  await expect(
    page.getByRole('button', { name: /Ventas sin enviar/ }),
  ).toHaveCount(0);

  const sales = (await (await page.request.get(`${api}/sales`)).json()) as {
    items: Array<{ confirmedAt: string | null; total: string }>;
  };
  const confirmed = sales.items.filter((s) => s.confirmedAt);
  expect(confirmed).toHaveLength(1);
  expect(Number(confirmed[0]!.total)).toBeCloseTo(5, 2);
});
