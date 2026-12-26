import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Impuesto por producto: se crea uno con tasa propia desde el formulario, otros dos por API
 * (exento y con la tasa general) y el cobro desglosa el impuesto de cada tasa.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('cobra cada producto con su impuesto y lo desglosa por tasa', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Impuestos');
  await page.getByLabel('Correo').fill(`impuestos-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Impuestos ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  const headers = { Origin: 'http://localhost:5174' };
  let counter = 0;
  const send = async (
    method: 'post' | 'patch',
    path: string,
    data: object,
    idempotent = false,
  ) => {
    const response = await page.request[method](`${api}/${path}`, {
      headers: idempotent
        ? { ...headers, 'Idempotency-Key': `e2e-tax-${unique}-${counter++}` }
        : headers,
      data,
    });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as { id: string; variantId?: string };
  };

  await send('patch', 'settings', { taxRate: '18', taxIncluded: false });
  await send('post', 'units', { code: 'UND', name: 'Unidad', precision: 0 });

  // Producto con impuesto propio, desde el formulario.
  await page.goto(`/${org}/products`);
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const form = page.getByRole('dialog', { name: 'Nuevo producto' });
  await form.getByLabel('Nombre').first().fill('Libro');
  await form.getByLabel('SKU').fill('LIBRO');
  await form.getByRole('combobox', { name: 'Unidad' }).click();
  await page.getByRole('option', { name: /Unidad/ }).click();
  await form.getByLabel('Costo').fill('10.00');
  await form.getByLabel(/^Precio/).fill('20.00');
  await form.getByLabel(/Impuesto propio/).fill('150');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    form.getByText('Escribe un porcentaje entre 0 y 100'),
  ).toBeVisible();
  await form.getByLabel(/Impuesto propio/).fill('10');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect(form).toBeHidden();
  const listed = (await (
    await page.request.get(`${api}/products?q=Libro`)
  ).json()) as {
    items: Array<{ taxRate: string | null }>;
  };
  expect(listed.items[0]!.taxRate).toBe('10.0000');

  const unit = (
    (await (await page.request.get(`${api}/units`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  const warehouse = (
    (await (await page.request.get(`${api}/warehouses`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  const stocked = [
    ...(
      (await (await page.request.get(`${api}/variants?q=LIBRO`)).json()) as {
        items: Array<{ id: string }>;
      }
    ).items.map((v) => v.id),
  ];
  for (const [name, sku, taxRate] of [
    ['Pan', 'PAN', '0'],
    ['Juguete', 'JUGUETE', undefined],
  ] as const) {
    const product = await send('post', 'products', {
      name,
      sku,
      unitId: unit.id,
      cost: '10.00',
      price: '20.00',
      ...(taxRate ? { taxRate } : {}),
    });
    stocked.push(product.variantId!);
  }
  for (const variantId of stocked)
    await send(
      'post',
      'inventory/adjustments',
      {
        warehouseId: warehouse.id,
        variantId,
        delta: '10',
        unitCost: '10.00',
        reason: 'Ingreso inicial',
      },
      true,
    );

  const register = (
    (await (await page.request.get(`${api}/cash-registers`)).json()) as {
      items: Array<{ id: string }>;
    }
  ).items[0]!;
  await send(
    'post',
    'cash-sessions',
    { cashRegisterId: register.id, opening: '0.00' },
    true,
  );

  await page.goto(`/${org}/sales`);
  for (const [term, name] of [
    ['LIBRO', /Libro/],
    ['PAN', /Pan/],
    ['JUGUETE', /Juguete/],
  ] as const) {
    await page.getByLabel('Buscar artículo').fill(term);
    await page.getByRole('button', { name }).first().click();
  }
  // Un descuento fijo de 9.00 sobre toda la venta: 3.00 a cada línea antes del impuesto.
  await page.getByLabel(/Descuento fijo/).fill('9.00');
  await page.getByRole('button', { name: 'Cobrar' }).click();
  const checkout = page.getByRole('dialog', { name: 'Cobrar venta' });
  await expect(checkout.getByText(/Impuestos \(varias tasas/)).toBeVisible();
  await expect(checkout.getByText('Impuesto al 18%')).toBeVisible();
  await expect(checkout.getByText('Impuesto al 10%')).toBeVisible();
  await expect(checkout.getByText('Impuesto al 0%')).toBeVisible();
  await expect(checkout.getByText('S/ 55.76').first()).toBeVisible(); // 51 + 1.70 + 3.06

  // Se cobra y el recibo y el reporte separan el impuesto por tasa.
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();
  const receipt = page.getByRole('dialog', { name: 'Recibo' });
  await expect(receipt.getByText('Impuesto al 10%')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto(`/${org}/reports`);
  await expect(page.getByText('Impuesto por tasa')).toBeVisible();
  await expect(
    page.getByText(/18%: S\/\s3\.06 · 10%: S\/\s1\.70 · 0%: S\/\s0\.00/),
  ).toBeVisible();

  // Una cotización se acepta al cobrar la venta que sale de ella.
  await page.goto(`/${org}/sales`);
  await page.getByLabel('Buscar artículo').fill('PAN');
  await page.getByRole('button', { name: /Pan/ }).first().click();
  await page.getByRole('button', { name: 'Cotizar' }).click();
  const quotes = page.getByRole('dialog', { name: 'Cotizaciones' });
  await expect(quotes.getByText(/Cotización C-0{7}1/)).toBeVisible();
  await quotes.getByRole('button', { name: 'Pasar al carrito' }).click();
  await page.getByRole('button', { name: 'Cobrar' }).click();
  const second = page.getByRole('dialog', { name: 'Cobrar venta' });
  // La propina se suma a lo que paga el cliente, pero no al total de la venta.
  await second.getByLabel('Propina').fill('2.00');
  await expect(second.getByLabel('Importe')).toHaveValue('22.00');
  await second.getByRole('button', { name: 'Confirmar venta' }).click();
  const tipped = page.getByRole('dialog', { name: 'Recibo' });
  await expect(tipped.getByText('Propina')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByLabel('Buscar artículo').fill('JUGUETE');
  await page
    .getByRole('button', { name: /Juguete/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Cotizar' }).click();
  await expect(quotes.getByText(/Cotización C-0{7}2/)).toBeVisible();
  await quotes.getByRole('button', { name: 'Ver todas' }).click();
  await expect(quotes.getByText('Aceptada')).toBeVisible();
  await expect(quotes.getByText('Vigente')).toBeVisible();

  // Metas de ventas: se fijan en Configuración y el panel muestra el avance.
  await page.goto(`/${org}/settings`);
  await page.getByLabel('Meta de ventas por día (opcional)').fill('100');
  await page.getByLabel('Meta de ventas por mes (opcional)').fill('1000');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Configuración guardada')).toBeVisible();
  await page.goto(`/${org}/dashboard`);
  const daily = page.getByRole('progressbar', { name: 'Meta del día' });
  await expect(daily).toBeVisible();
  await expect(page.getByText(/de S\/\s100\.00/)).toBeVisible();
  await expect(
    page.getByRole('progressbar', { name: 'Meta del mes' }),
  ).toBeVisible();
  await expect(page.getByText(/de S\/\s1,000\.00/)).toBeVisible();

  // Niveles de clientes: se definen en Configuración y la ficha dice cuánto falta.
  await page.goto(`/${org}/settings`);
  await page.getByLabel('Puntos para clientes (% de lo que compran)').fill('2');
  await page.getByLabel('Nivel 1: nombre').fill('Plata');
  await page.getByLabel('Nivel 1: gasto mínimo').fill('100');
  await page.getByLabel('Nivel 1: % de puntos').fill('5');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Configuración guardada')).toBeVisible();
  const made = await page.request.post(
    `/api/bff/organizations/${org}/customers`,
    {
      headers: { Origin: 'http://localhost:5174' },
      data: { name: 'Cliente Nivel', consent: true },
    },
  );
  expect(made.ok(), await made.text()).toBe(true);
  await page.goto(`/${org}/customers`);
  await page
    .getByRole('row', { name: /Cliente Nivel/ })
    .getByRole('button', { name: 'Compras' })
    .click();
  await expect(
    page.getByText(/Le faltan S\/\s100\.00 para Plata \(5 %\)/),
  ).toBeVisible();
});
