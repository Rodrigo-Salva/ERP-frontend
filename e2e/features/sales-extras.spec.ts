import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Pantallas agregadas después de la primera versión: cupón y número de operación en el cobro,
 * plan de cuotas y cumpleaños del cliente, pestaña Rentabilidad con sus descargas y envío de
 * la orden de compra por WhatsApp (sin servicio configurado debe avisarlo con claridad).
 */
type Row = Record<string, string | number | boolean | null | undefined>;
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('cupón, número de operación, cuotas, cumpleaños, rentabilidad y WhatsApp al proveedor', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña Extras');
  await page.getByLabel('Correo').fill(`extras-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Bodega ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  let counter = 0;

  const send = async (
    method: 'post' | 'patch',
    path: string,
    data: unknown = {},
  ) => {
    const response = await page.request[method](`${api}/${path}`, {
      headers: {
        'Idempotency-Key': `e2e-${unique}-${(counter += 1)}`,
        Origin: 'http://localhost:5174',
      },
      data,
    });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as Row;
  };
  const read = async (path: string) =>
    (await (await page.request.get(`${api}/${path}`)).json()) as {
      items: Array<Row>;
    };

  // --- Datos de partida (por API, para que la prueba se concentre en las pantallas) ---
  const warehouse = (await read('warehouses')).items[0]!;
  await send('post', 'products/import', {
    warehouseId: warehouse.id,
    rows: [
      {
        name: 'Cuaderno extras',
        sku: `CUX-${unique}`.toUpperCase(),
        cost: '1.00',
        price: '10.00',
        initialStock: '50',
      },
    ],
  });
  const variant = (
    await read(`variants?q=Cuaderno&warehouseId=${warehouse.id}`)
  ).items[0]!;
  const register = (await read('cash-registers')).items[0]!;
  const session = await send('post', 'cash-sessions', {
    cashRegisterId: register.id,
    opening: '10.00',
  });
  const customer = await send('post', 'customers', {
    name: 'Cliente Cuotas',
    consent: true,
    phone: '955 111 222',
    creditLimit: '500',
    birthday: '1990-05-17',
  });
  await send('post', 'payment-methods', {
    name: 'Yape E2E',
    code: 'YAPEE2E',
    isCash: false,
    requiresReference: true,
  });
  // Una venta al fiado de 50,00 deja deuda para armar el plan de cuotas.
  const creditDraft = await send('post', 'sales', {
    warehouseId: warehouse.id,
    cashSessionId: session.id,
    customerId: customer.id,
    lines: [{ variantId: variant.id, quantity: '5', discountRate: '0' }],
  });
  await send('post', `sales/${creditDraft.id}/confirm`, {
    payments: [],
    expectedTotal: creditDraft.total,
    credit: true,
  });
  // Orden de compra enviada al proveedor.
  const supplier = await send('post', 'suppliers', {
    name: 'Proveedor E2E',
    phone: '944 000 111',
  });
  const order = await send('post', 'purchase-orders', {
    warehouseId: warehouse.id,
    supplierId: supplier.id,
    lines: [{ variantId: variant.id, quantity: '5', unitCost: '1.00' }],
  });
  await send('post', `purchase-orders/${order.id}/send`);

  // --- Cumpleaños y plan de cuotas en Clientes ---
  await page.goto(`/${org}/customers`);
  const row = page.getByRole('row', { name: /Cliente Cuotas/ });
  await row.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByLabel('Cumpleaños (opcional)')).toHaveValue(
    '1990-05-17',
  );
  await page.keyboard.press('Escape');

  await row.getByRole('button', { name: 'Cuenta' }).click();
  const account = page.getByRole('dialog', {
    name: /Cuenta de Cliente Cuotas/,
  });
  await expect(account.getByText(/Debe/)).toBeVisible();
  await account.getByRole('button', { name: 'Crear plan' }).click();
  await account.getByLabel(/N\.º de cuotas/).fill('2');
  await account.getByLabel('Primera cuota').fill('2027-03-01');
  await account.getByRole('button', { name: 'Guardar plan' }).click();
  await expect(page.getByText('Calendario de cuotas guardado')).toBeVisible();
  await expect(account.getByText('2027-03-01')).toBeVisible();
  await expect(account.getByText('Pendiente')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // --- Cupón creado desde Configuración ---
  await page.goto(`/${org}/settings`);
  await page.getByRole('tab', { name: 'Cupones' }).click();
  await page.getByRole('button', { name: 'Nuevo cupón' }).click();
  await page.getByLabel('Código').fill('E2E10');
  await page.getByLabel('Descuento (%)').fill('10');
  await page.getByRole('button', { name: 'Crear cupón' }).click();
  await expect(page.getByText('E2E10')).toBeVisible();

  // --- Cobro con cupón y número de operación ---
  await page.goto(`/${org}/sales`);
  await expect(
    page.getByRole('heading', { name: 'Punto de venta' }),
  ).toBeVisible();
  await page.getByLabel('Buscar artículo').fill('Cuaderno');
  await page.getByRole('button', { name: /Cuaderno extras/ }).click();
  await page.getByLabel('Cupón de descuento').fill('e2e10');
  await page.getByRole('button', { name: 'Cobrar' }).click();
  const checkout = page.getByRole('dialog', { name: 'Cobrar venta' });
  await expect(checkout.getByText('Descuento')).toBeVisible();
  await checkout.getByRole('combobox', { name: 'Método de pago' }).click();
  await page.getByRole('option', { name: 'Yape E2E' }).click();
  const reference = checkout.getByLabel('Número de operación');
  await expect(reference).toBeVisible();
  await expect(
    checkout.getByRole('button', { name: 'Confirmar venta' }),
  ).toBeDisabled(); // sin número de operación no se puede cobrar
  await reference.fill('OP-123456');
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();
  await expect(checkout).toBeHidden();
  const sales = await read('sales');
  const paid = sales.items.find(
    (s) => s.confirmedAt && Number(s.credit ?? 0) === 0,
  );
  expect(paid, 'venta cobrada con cupón').toBeTruthy();
  expect(Number(paid!.discount)).toBeGreaterThan(0);

  // --- Rentabilidad y proyección de caja ---
  await page.goto(`/${org}/reports`);
  await page.getByRole('tab', { name: 'Rentabilidad' }).click();
  await expect(page.getByText('Proyección de caja a 30 días')).toBeVisible();
  const links = page.getByRole('link', {
    name: /Rentabilidad (Excel|CSV)|Proyección (Excel|CSV)/,
  });
  await expect(links).toHaveCount(4);
  for (const link of await links.all()) {
    const href = (await link.getAttribute('href'))!;
    const response = await page.request.get(href);
    expect(response.status(), href).toBe(200);
  }

  // --- Orden de compra: avisa si WhatsApp no está configurado ---
  await page.goto(`/${org}/purchases`);
  await page.getByRole('button', { name: 'WhatsApp' }).click();
  await expect(page.getByText(/WhatsApp no está configurado/)).toBeVisible();
});
