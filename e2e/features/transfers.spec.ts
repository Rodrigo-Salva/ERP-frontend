import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Transferencias: se envía mercadería de un almacén a otro y se recibe solo una parte; lo que
 * faltó vuelve al origen y la lista lo muestra.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('recibe una transferencia parcial y el faltante vuelve al origen', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Transferencias');
  await page.getByLabel('Correo').fill(`transf-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Almacén ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  const api = `/api/bff/organizations/${org}`;
  const headers = { Origin: 'http://localhost:5174' };
  let counter = 0;
  const call = async (path: string, data: object, idempotent = false) => {
    const response = await page.request.post(`${api}/${path}`, {
      headers: idempotent
        ? { ...headers, 'Idempotency-Key': `e2e-transf-${unique}-${counter++}` }
        : headers,
      data,
    });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as { id: string; variantId?: string };
  };

  // Un segundo almacén, un producto y 10 unidades en el principal.
  const branches = (await (
    await page.request.get(`${api}/branches`)
  ).json()) as {
    items: Array<{ id: string }>;
  };
  const source = (await (
    await page.request.get(`${api}/warehouses`)
  ).json()) as {
    items: Array<{ id: string }>;
  };
  const second = await call('warehouses', {
    branchId: branches.items[0]!.id,
    name: 'Bodega norte',
    code: 'NORTE',
  });
  const unit = await call('units', { code: 'UND', name: 'Unidad' });
  const product = await call('products', {
    name: 'Cuaderno',
    sku: 'CUAD',
    unitId: unit.id,
    cost: '3.00',
    price: '5.00',
  });
  await call(
    'inventory/adjustments',
    {
      warehouseId: source.items[0]!.id,
      variantId: product.variantId,
      delta: '10',
      unitCost: '3.00',
      reason: 'Ingreso inicial',
    },
    true,
  );
  const transfer = await call('inventory/transfers', {
    sourceWarehouseId: source.items[0]!.id,
    targetWarehouseId: second.id,
    reason: 'Reposición norte',
    lines: [{ variantId: product.variantId, quantity: '4' }],
  });
  await call(`inventory/transfers/${transfer.id}/send`, {}, true);

  await page.goto(`/${org}/inventory`);
  await page.getByRole('tab', { name: 'Transferencias' }).click();
  await expect(page.getByText('Reposición norte')).toBeVisible();
  await page.getByRole('button', { name: 'Recibir' }).click();
  const dialog = page.getByRole('dialog', { name: 'Recibir transferencia' });
  await expect(dialog.getByText('Enviado: 4')).toBeVisible();

  // Más de lo enviado no se puede confirmar.
  const received = dialog.getByLabel('Llegaron de Cuaderno');
  await expect(received).toHaveValue('4');
  await received.fill('5');
  await expect(received).toHaveAttribute('aria-invalid', 'true');
  await received.fill('3');
  await dialog.getByRole('button', { name: 'Confirmar recepción' }).click();

  await expect(page.getByText('llegaron 3; faltaron 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recibir' })).toHaveCount(0);

  // Los saldos: 7 en el origen (10 - 4 + 1 devuelto) y 3 en el destino.
  const balances = (await (
    await page.request.get(`${api}/inventory/balances`)
  ).json()) as { items: Array<{ warehouseId: string; quantity: string }> };
  const of = (id: string) =>
    Number(balances.items.find((b) => b.warehouseId === id)?.quantity ?? 0);
  expect(of(source.items[0]!.id)).toBe(7);
  expect(of(second.id)).toBe(3);
});
