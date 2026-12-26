import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Promociones programadas: se crea un "lleva 2, paga 1" desde la pantalla y el punto de venta
 * lo aplica solo al cobrar.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('crea una promoción 2x1 y el cobro la aplica sola', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Promos');
  await page.getByLabel('Correo').fill(`promos-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Promos ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  let n = 0;
  const send = async (path: string, data: object) => {
    const response = await page.request.post(`${api}/${path}`, {
      headers: {
        Origin: 'http://localhost:5174',
        'Idempotency-Key': `e2e-promo-${unique}-${n++}`,
      },
      data,
    });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as {
      id: string;
      variantId: string;
      items?: Array<{ id: string }>;
    };
  };
  const unit = await send('units', {
    code: 'UND',
    name: 'Unidad',
    precision: 0,
  });
  const product = await send('products', {
    name: 'Chocolate',
    sku: 'CHOCO',
    unitId: unit.id,
    cost: '3.00',
    price: '10.00',
  });
  const warehouse = (
    (await (await page.request.get(`${api}/warehouses`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  const register = (
    (await (await page.request.get(`${api}/cash-registers`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  await send('inventory/adjustments', {
    warehouseId: warehouse.id,
    variantId: product.variantId,
    delta: '10',
    unitCost: '3.00',
    reason: 'Ingreso inicial',
  });
  await send('cash-sessions', { cashRegisterId: register.id, opening: '0.00' });

  // La promoción se crea desde Productos → Promociones.
  await page.goto(`/${org}/products`);
  await page.getByRole('button', { name: 'Promociones' }).click();
  const dialog = page.getByRole('dialog', { name: 'Promociones' });
  await dialog.getByRole('button', { name: 'Nueva promoción' }).click();
  await dialog.getByLabel('Nombre').fill('Chocolate 2x1');
  await dialog
    .getByPlaceholder('Añadir un artículo a la promoción')
    .fill('Chocolate');
  await dialog
    .getByRole('button', { name: /Chocolate/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'Guardar promoción' }).click();
  await expect(dialog.getByText('Chocolate 2x1')).toBeVisible();
  await expect(dialog.getByText(/Lleva 2, paga 1 · siempre/)).toBeVisible();
  await page.keyboard.press('Escape');

  // En el punto de venta, dos chocolates cuestan uno (S/ 20.00 - S/ 10.00).
  await page.goto(`/${org}/sales`);
  await page.getByLabel('Buscar artículo').fill('CHOCO');
  await page
    .getByRole('button', { name: /Chocolate/ })
    .first()
    .click();
  await page.getByLabel('Cantidad de Chocolate').fill('2');
  await page.getByRole('button', { name: 'Cobrar' }).click();
  const checkout = page.getByRole('dialog', { name: 'Cobrar venta' });
  await expect(checkout.getByText(/-S\/\s10\.00/)).toBeVisible();
  await expect(checkout.getByText(/S\/\s10\.00/).first()).toBeVisible();
});
