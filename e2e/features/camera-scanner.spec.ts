import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Escáner por cámara: el navegador de pruebas no trae lector ni cámara, así que se simulan
 * (un lector que siempre "ve" el mismo código y una cámara de lienzo). Se comprueba el recorrido
 * real de la pantalla: el código llena el campo de un producto y elige el artículo en un selector.
 */
type Row = Record<string, string | number | boolean | null | undefined>;
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';
const CODE = '7750001112223';

test.beforeEach(async ({ page }) => {
  await page.addInitScript((code) => {
    (window as unknown as Record<string, unknown>).BarcodeDetector = class {
      detect() {
        return Promise.resolve([{ rawValue: code }]);
      }
    };
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d');
    // Un lienzo solo emite cuadros cuando cambia: se redibuja sin parar.
    setInterval(() => {
      context!.fillStyle = `hsl(${Date.now() % 360} 50% 50%)`;
      context!.fillRect(0, 0, 64, 48);
    }, 50);
    navigator.mediaDevices.getUserMedia = () =>
      Promise.resolve(canvas.captureStream());
  }, CODE);
});

test('lee un código con la cámara para un producto nuevo y para elegir un insumo', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Escáner');
  await page.getByLabel('Correo').fill(`escaner-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Bodega ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;

  const unit = await page.request.post(`${api}/units`, {
    headers: { Origin: 'http://localhost:5174' },
    data: { name: 'Unidad', code: 'UND', precision: 0 },
  });
  expect(unit.ok(), await unit.text()).toBe(true);

  // --- Producto nuevo: el código leído llena el campo de código de barras ---
  await page.goto(`/${org}/products`);
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const form = page.getByRole('dialog', { name: 'Nuevo producto' });
  await form.getByRole('button', { name: /Escanear/ }).click();
  await expect(form.getByLabel('Código de barras')).toHaveValue(CODE);

  await form.getByLabel('Nombre').first().fill('Agua mineral');
  await form.getByLabel('SKU').fill(`AGUA-${unique}`.toUpperCase());
  await form.getByRole('combobox', { name: 'Unidad' }).click();
  await page.getByRole('option', { name: /Unidad/ }).click();
  await form.getByLabel('Costo').fill('1.50');
  await form.getByLabel(/^Precio/).fill('2.50');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  const products = (await (
    await page.request.get(`${api}/products?q=Agua`)
  ).json()) as {
    items: Row[];
  };
  expect(products.items[0]).toMatchObject({ barcode: CODE });

  // --- Selector de artículos: el código elige el producto sin escribir ---
  await page.goto(`/${org}/production`);
  await page.getByRole('tab', { name: 'Recetas' }).click();
  await page.getByRole('button', { name: 'Nueva receta' }).click();
  const recipe = page.getByRole('dialog', { name: 'Nueva receta' });
  await recipe
    .getByRole('button', { name: /Escanear/ })
    .first()
    .click();
  await expect(recipe.getByText('Agua mineral').first()).toBeVisible();
});
