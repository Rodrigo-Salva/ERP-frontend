import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Tarjetas de regalo: se vende una desde el punto de venta y se usa como parte del pago.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('vende una tarjeta de regalo y la usa para pagar parte de una venta', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Regalos');
  await page.getByLabel('Correo').fill(`gift-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Regalos ${unique}`);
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
        'Idempotency-Key': `e2e-gift-${unique}-${n++}`,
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

  await page.goto(`/${org}/sales`);
  await page.getByRole('button', { name: 'Tarjetas de regalo' }).click();
  const cards = page.getByRole('dialog', { name: 'Tarjetas de regalo' });
  await cards.getByLabel('Monto de la tarjeta').fill('15.00');
  await cards.getByRole('button', { name: 'Vender tarjeta' }).click();
  const sold = cards.getByRole('status', { name: 'Tarjeta vendida' });
  await expect(sold).toContainText('GC-');
  const code = (/GC-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(
    (await sold.textContent()) ?? '',
  ) ?? [''])[0];
  expect(code).not.toBe('');
  await page.keyboard.press('Escape');

  // Cobra un chocolate de 10: la tarjeta cubre todo y le queda saldo.
  await page.getByLabel('Buscar artículo').fill('CHOCO');
  await page
    .getByRole('button', { name: /Chocolate/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Cobrar' }).click();
  const checkout = page.getByRole('dialog', { name: 'Cobrar venta' });
  await checkout.getByLabel('Código de tarjeta de regalo').fill(code);
  await checkout.getByRole('button', { name: 'Aplicar tarjeta' }).click();
  await expect(checkout.getByText(/usa S\/\s10\.00/)).toBeVisible();
  await expect(checkout.getByText(/saldo S\/\s15\.00/)).toBeVisible();
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();
  await expect(checkout).toBeHidden();
  await page
    .getByRole('dialog', { name: 'Recibo' })
    .getByRole('button', { name: 'Cerrar' })
    .first()
    .click();

  // El saldo quedó en 5.
  await page.getByRole('button', { name: 'Tarjetas de regalo' }).click();
  const again = page.getByRole('dialog', { name: 'Tarjetas de regalo' });
  await again.getByLabel('Código').fill(code);
  await again.getByRole('button', { name: 'Consultar' }).click();
  await expect(again.getByText(/saldo\s+S\/\s5\.00/)).toBeVisible();
});
