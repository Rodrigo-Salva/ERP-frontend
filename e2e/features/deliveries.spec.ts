import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Reparto: se registra un repartidor desde la pantalla, se asigna un pedido a domicilio,
 * sale en camino, falla una entrega con su motivo y todo queda en el historial.
 */
type Row = Record<string, string | number | boolean | null | undefined>;
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('asigna un pedido a un repartidor, lo manda en camino y anota una entrega fallida', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Reparto');
  await page.getByLabel('Correo').fill(`reparto-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Panadería ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  let counter = 0;

  const send = async (path: string, data: unknown = {}) => {
    const response = await page.request.post(`${api}/${path}`, {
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

  // Datos de partida por API: un pedido a domicilio con adelanto.
  const warehouse = (await read('warehouses')).items[0]!;
  await send('products/import', {
    warehouseId: warehouse.id,
    rows: [
      {
        name: 'Torta reparto',
        sku: `TOR-${unique}`.toUpperCase(),
        cost: '5.00',
        price: '30.00',
        initialStock: '20',
      },
    ],
  });
  const variant = (await read(`variants?q=Torta&warehouseId=${warehouse.id}`))
    .items[0]!;
  const register = (await read('cash-registers')).items[0]!;
  const session = await send('cash-sessions', {
    cashRegisterId: register.id,
    opening: '0.00',
  });
  const method = (await read('payment-methods')).items.find((m) => m.isCash)!;
  const customer = await send('customers', {
    name: 'Cliente Domicilio',
    consent: true,
    phone: '977 123 456',
  });
  await send('layaways', {
    warehouseId: warehouse.id,
    cashSessionId: session.id,
    customerId: customer.id,
    delivery: { address: 'Jr. de la Unión 456, Lima' },
    lines: [{ variantId: variant.id, quantity: '1' }],
    deposit: { methodId: method.id, amount: '10.00' },
  });

  // --- Repartidor nuevo desde la pantalla ---
  await page.goto(`/${org}/deliveries`);
  await expect(
    page.getByRole('heading', { name: 'Reparto', level: 1 }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Repartidores' }).click();
  await page.getByRole('button', { name: 'Nuevo repartidor' }).click();
  await page.getByLabel('Nombre').fill('Pedro Ríos');
  await page.getByLabel('Teléfono').fill('966 000 111');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('cell', { name: /Pedro Ríos/ })).toBeVisible();

  // --- El pedido aparece por asignar, con lo que hay que cobrar ---
  await page.getByRole('tab', { name: 'Pedidos' }).click();
  const pending = page.getByRole('region', { name: 'Por asignar' });
  const card = pending.getByRole('article').filter({
    hasText: 'Cliente Domicilio',
  });
  await expect(card).toContainText('Jr. de la Unión 456, Lima');
  await expect(card).toContainText('cobrar');
  await expect(card).toContainText(/20[.,]00/);

  // --- Asignar ---
  await card
    .getByRole('combobox', { name: /Repartidor de Cliente Domicilio/ })
    .click();
  await page.getByRole('option', { name: 'Pedro Ríos' }).click();
  await card.getByRole('button', { name: 'Asignar' }).click();
  const assigned = page.getByRole('region', { name: 'Asignados' });
  const assignedCard = assigned.getByRole('article').filter({
    hasText: 'Cliente Domicilio',
  });
  await expect(assignedCard).toBeVisible();
  await expect(pending.getByRole('article')).toHaveCount(0);

  // --- En camino ---
  await assignedCard.getByRole('button', { name: 'En camino' }).click();
  const onTheWay = page.getByRole('region', { name: 'En camino' });
  const movingCard = onTheWay.getByRole('article').filter({
    hasText: 'Cliente Domicilio',
  });
  await expect(movingCard).toContainText('con Pedro Ríos');

  // --- No se pudo entregar: pide motivo y vuelve a asignados ---
  await movingCard.getByRole('button', { name: 'No se pudo entregar' }).click();
  const dialog = page.getByRole('dialog', { name: 'No se pudo entregar' });
  await dialog.getByRole('button', { name: 'Anotar' }).click();
  await expect(dialog.getByText('Escribe al menos 3 letras')).toHaveCount(0); // aún sin texto: no envía
  await dialog.getByLabel('¿Qué pasó?').fill('Nadie abrió la puerta');
  await dialog.getByRole('button', { name: 'Anotar' }).click();
  await expect(dialog).toBeHidden();
  const retried = assigned.getByRole('article').filter({
    hasText: 'Cliente Domicilio',
  });
  await expect(retried).toContainText('1 intento fallido');

  // --- Historial ---
  await retried.getByRole('button', { name: 'Historial' }).click();
  const history = page.getByRole('dialog', { name: 'Historial del pedido' });
  await expect(history.getByText('No se pudo entregar')).toBeVisible();
  await expect(history.getByText('“Nadie abrió la puerta”')).toBeVisible();
  await expect(history.getByText('Salió en camino')).toBeVisible();
  await expect(history.getByText('Asignado · Pedro Ríos')).toBeVisible();
});
