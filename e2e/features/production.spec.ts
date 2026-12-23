import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Producción: se crea una receta desde la pantalla, se produce y el inventario refleja que
 * se gastaron los insumos y apareció el producto terminado, con su costo real.
 */
type Row = Record<string, string | number | boolean | null | undefined>;
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('crea una receta y produce: gasta insumos y suma producto al costo real', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña Pastelería');
  await page.getByLabel('Correo').fill(`produccion-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Pastelería ${unique}`);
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

  // Insumos en kilos (admiten decimales) y el producto terminado, por API.
  const warehouse = (await read('warehouses')).items[0]!;
  await send('units', { name: 'Kilogramo', code: 'KG', precision: 3 });
  await send('products/import', {
    warehouseId: warehouse.id,
    rows: [
      {
        name: 'Harina fina',
        sku: `HAR-${unique}`.toUpperCase(),
        unit: 'KG',
        cost: '3.00',
        price: '5.00',
        initialStock: '50',
      },
      {
        name: 'Azúcar rubia',
        sku: `AZU-${unique}`.toUpperCase(),
        unit: 'KG',
        cost: '4.00',
        price: '6.00',
        initialStock: '10',
      },
      {
        name: 'Torta de vainilla',
        sku: `TOR-${unique}`.toUpperCase(),
        cost: '0.00',
        price: '30.00',
      },
    ],
  });

  // --- Receta nueva desde la pantalla ---
  await page.goto(`/${org}/production`);
  await expect(
    page.getByRole('heading', { name: 'Producción', level: 1 }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Recetas' }).click();
  await page.getByRole('button', { name: 'Nueva receta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva receta' });

  await dialog
    .getByPlaceholder('Busca el producto que vas a producir')
    .fill('Torta');
  await dialog.getByRole('button', { name: /Torta de vainilla/ }).click();
  await dialog.getByLabel('Unidades que rinde una tanda').fill('2');

  await dialog.getByPlaceholder('Agrega un insumo').fill('Harina');
  await dialog.getByRole('button', { name: /Harina fina/ }).click();
  await dialog.getByLabel('Cantidad de Harina fina').fill('1.5');
  await dialog.getByPlaceholder('Agrega un insumo').fill('Azúcar');
  await dialog.getByRole('button', { name: /Azúcar rubia/ }).click();
  await dialog.getByLabel('Cantidad de Azúcar rubia').fill('0.5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();

  // Costo estimado por unidad: (1,5 × 3,00 + 0,5 × 4,00) / 2 = 3,25.
  const row = page.getByRole('row', { name: /Torta de vainilla/ });
  await expect(row).toContainText(/3[.,]25/);
  await expect(row).toContainText('1.5 × Harina fina');

  // --- Producir 4 tandas ---
  await page.getByRole('tab', { name: 'Producir' }).click();
  await expect(page.getByRole('button', { name: 'Producir' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Receta' }).click();
  await page.getByRole('option', { name: 'Torta de vainilla' }).click();
  await page.getByLabel('Tandas').fill('4');
  await expect(page.getByText(/Producirás 8 Torta de vainilla/)).toBeVisible();
  await expect(page.getByText(/6 × Harina fina/)).toBeVisible();
  await expect(page.getByText(/2 × Azúcar rubia/)).toBeVisible();
  await page.getByRole('button', { name: 'Producir' }).click();
  await expect(
    page.getByText(/Producción registrada: 8 × Torta de vainilla/),
  ).toBeVisible();

  // Aparece en producciones recientes con el costo real (26,00 en total).
  const run = page.getByRole('row', { name: /Torta de vainilla/ });
  await expect(run).toContainText(/26[.,]00/);
  await expect(run).toContainText(/3[.,]25/);

  // --- El inventario lo refleja ---
  const balances = (
    await read(`inventory/balances?warehouseId=${warehouse.id}&limit=100`)
  ).items;
  const stockOf = (prefix: string) =>
    Number(balances.find((b) => String(b.sku).startsWith(prefix))?.quantity);
  expect(stockOf('HAR-')).toBe(44);
  expect(stockOf('AZU-')).toBe(8);
  expect(stockOf('TOR-')).toBe(8);
});
