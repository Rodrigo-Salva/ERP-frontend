import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Listas de precios: se crea una lista con un precio propio, se la da a un cliente y la
 * venta de ese cliente sale con el precio de la lista.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('crea una lista de precios y se la da a un cliente', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Listas');
  await page.getByLabel('Correo').fill(`listas-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Listas ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  const headers = { Origin: 'http://localhost:5174' };

  const unit = await page.request.post(`${api}/units`, {
    headers,
    data: { code: 'UND', name: 'Unidad', precision: 0 },
  });
  const { id: unitId } = (await unit.json()) as { id: string };
  const product = await page.request.post(`${api}/products`, {
    headers,
    data: {
      name: 'Cuaderno',
      sku: 'CUAD',
      unitId,
      cost: '5.00',
      price: '10.00',
    },
  });
  expect(product.ok(), await product.text()).toBe(true);
  const { variantId } = (await product.json()) as { variantId: string };
  const customer = await page.request.post(`${api}/customers`, {
    headers,
    data: { name: 'Librería Mayor', consent: true },
  });
  const { id: customerId } = (await customer.json()) as { id: string };

  // Lista con un precio propio, desde la pantalla.
  await page.goto(`/${org}/customers`);
  await page.getByRole('button', { name: 'Listas de precios' }).click();
  const lists = page.getByRole('dialog', { name: 'Listas de precios' });
  await lists.getByLabel('Nombre de la lista').fill('Distribuidores');
  await lists.getByRole('button', { name: 'Crear lista' }).click();
  await lists
    .getByRole('button', { name: 'Precios de Distribuidores' })
    .click();
  await lists.getByLabel('Buscar artículo para la lista').fill('Cuaderno');
  await lists.getByRole('button', { name: 'Agregar Cuaderno' }).click();
  await lists.getByLabel('Precio del artículo nuevo').fill('6.50');
  await lists.getByRole('button', { name: 'Guardar precios' }).click();
  await expect(lists.getByLabel('Precio de Cuaderno')).toHaveValue('6.5');
  await page.keyboard.press('Escape');

  // Se la da al cliente desde su ficha.
  await page
    .getByRole('row', { name: /Librería Mayor/ })
    .getByRole('button', { name: /Editar/ })
    .click();
  const form = page.getByRole('dialog', { name: /Editar cliente|Cliente/ });
  await form.getByRole('combobox', { name: 'Lista de precios' }).click();
  await page.getByRole('option', { name: 'Distribuidores' }).click();
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();

  // La venta de ese cliente sale con el precio de la lista (el normal es 10.00).
  const cashRegister = (
    (await (await page.request.get(`${api}/cash-registers`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  const warehouse = (
    (await (await page.request.get(`${api}/warehouses`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  const session = await page.request.post(`${api}/cash-sessions`, {
    headers: { ...headers, 'Idempotency-Key': `e2e-lists-${unique}-a` },
    data: { cashRegisterId: cashRegister.id, opening: '0.00' },
  });
  const { id: cashSessionId } = (await session.json()) as { id: string };
  const draft = await page.request.post(`${api}/sales`, {
    headers,
    data: {
      warehouseId: warehouse.id,
      cashSessionId,
      customerId,
      lines: [{ variantId, quantity: '2' }],
    },
  });
  expect(draft.ok(), await draft.text()).toBe(true);
  const sale = (await draft.json()) as {
    lines: Array<{ price: string }>;
    gross: string;
  };
  expect(Number(sale.lines[0]!.price)).toBe(6.5);
  expect(Number(sale.gross)).toBe(13);
});
