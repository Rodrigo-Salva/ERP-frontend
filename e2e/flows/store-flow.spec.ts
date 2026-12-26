import { expect, test, type Page } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Flujo demostrable de la especificación (sección 1):
 * registrar tienda → crear producto → recibir mercadería → abrir caja → vender y emitir
 * recibo → cerrar caja → consultar ventas y reportes.
 */
const unique = Date.now().toString(36);
const email = `e2e-${unique}@example.test`;
const password = 'clave-e2e-solo-pruebas-2026';

/** Elige una opción del selector propio (lista desplegable) por su etiqueta o posición. */
async function choose(
  page: Page,
  field: string | RegExp,
  option: string | number,
  exact = false,
) {
  await page.getByRole('combobox', { name: field, exact }).click();
  const options = page.getByRole('option');
  await (
    typeof option === 'number'
      ? options.nth(option)
      : options.filter({ hasText: option }).first()
  ).click();
}

async function go(page: Page, organizationId: string, path: string) {
  await page.goto(`/${organizationId}/${path}`);
}

test('operación completa de una tienda', async ({ page }, testInfo) => {
  // Es un solo recorrido largo (más de un minuto): el límite general de 90 s le queda justo.
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  // Cualquier excepción no controlada del navegador es un fallo, aunque la prueba siga.
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
    console.log('PAGEERROR:', error.message);
  });

  // 1. Registro de la tienda (moneda y región explícitas, no asumidas).
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueña E2E');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Tienda E2E ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const organizationId = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible();

  // La sesión vive en una cookie httpOnly: el JavaScript de la página no la ve.
  expect(await page.evaluate(() => document.cookie)).not.toContain(
    'erp_session',
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible();

  // 2. Unidad y producto.
  await go(page, organizationId, 'products/categories');
  await page.getByRole('tab', { name: 'Unidades de medida' }).click();
  await page.getByRole('button', { name: 'Nueva unidad' }).click();
  await page.getByLabel('Nombre').fill('Unidad');
  await page.getByLabel('Código').fill('und');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('cell', { name: /^Unidad/ })).toBeVisible();

  await go(page, organizationId, 'products');
  await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
  await page.getByLabel('Nombre').fill('Producto sin guardar');
  await page.getByRole('button', { name: 'Cerrar' }).click();
  const discard = page.getByRole('dialog', {
    name: '¿Descartar los cambios?',
  });
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Seguir editando' }).click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Producto sin guardar');
  await page.keyboard.press('Escape');
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Descartar cambios' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Nuevo producto' }),
  ).not.toBeVisible();

  await page.getByRole('button', { name: 'Nuevo producto' }).first().click();
  await page.getByLabel('Nombre').fill('Agua 500 ml');
  await page.getByLabel('SKU').fill('agua-500');
  await choose(page, 'Unidad', 'Unidad (UND)');
  await page.getByLabel('Costo').fill('1.00');
  await page.getByLabel('Precio de venta').fill('2.50');
  await page.getByLabel('Umbral de stock bajo').fill('2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('AGUA-500')).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Producto creado' }),
  ).not.toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('products-desktop.png'),
    fullPage: true,
  });

  // 3. Proveedor, orden de compra y recepción.
  await go(page, organizationId, 'purchases');
  await page.getByRole('tab', { name: 'Proveedores' }).click();
  await page.getByRole('button', { name: 'Nuevo proveedor' }).click();
  await page.getByLabel('Nombre').fill('Distribuidora Sur');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    page.getByRole('cell', { name: /Distribuidora Sur/ }),
  ).toBeVisible();

  await page.getByRole('tab', { name: 'Órdenes de compra' }).click();
  await page.getByRole('button', { name: 'Nueva orden de compra' }).click();
  await choose(page, 'Proveedor', 'Distribuidora Sur', true);
  await choose(page, 'Almacén de destino', 'Principal');
  await page.getByLabel('Buscar artículo').fill('AGUA');
  await page.getByRole('button', { name: /Agua 500 ml/ }).click();
  await page.getByLabel('Cantidad de Agua 500 ml').fill('10');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const order = page.getByRole('row', { name: /Distribuidora Sur/ });
  await expect(order.getByText('Borrador')).toBeVisible();
  await order.getByRole('button', { name: 'Enviar' }).click();
  await expect(order.getByText('Enviada')).toBeVisible();
  await order.getByRole('button', { name: 'Recibir' }).click();
  await page.getByRole('button', { name: 'Registrar recepción' }).click();
  await expect(order.getByText('Recibida', { exact: true })).toBeVisible();

  // El inventario refleja la recepción una sola vez.
  await go(page, organizationId, 'inventory');
  await expect(
    page.getByRole('row', { name: /Agua 500 ml.*10/ }),
  ).toBeVisible();

  // 4. Sin caja abierta no se puede vender; se abre y se vende.
  await go(page, organizationId, 'sales');
  await expect(page.getByText('No hay una caja abierta')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir caja' }).first().click();
  await choose(page, 'Punto de caja', 1);
  await page.getByLabel('Fondo inicial').fill('100.00');
  await page.getByRole('button', { name: 'Abrir caja' }).last().click();
  await expect(
    page.getByRole('heading', { name: 'Punto de venta' }),
  ).toBeVisible();

  await page.getByLabel('Buscar artículo').fill('AGUA');
  await expect(
    page.getByRole('button', { name: /Agua 500 ml.*Stock: 10/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Agua 500 ml/ }).click();
  await page.getByLabel('Cantidad de Agua 500 ml').fill('11');
  await expect(page.getByText('Stock disponible: 10')).toBeVisible();
  await page.getByLabel('Cantidad de Agua 500 ml').fill('2');

  // Venta en espera: sobrevive a una recarga y se retoma tal como estaba.
  await page.getByRole('button', { name: 'En espera' }).click();
  await expect(page.getByText('El carrito está vacío')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Retomar' }).click();
  await expect(page.getByLabel('Cantidad de Agua 500 ml')).toHaveValue('2');

  // Descuento general: el mismo % en todas las líneas; se deja otra vez en 0.
  await page.getByLabel('Descuento a toda la venta %').fill('10');
  await page.getByRole('button', { name: 'Aplicar a todo' }).click();
  await expect(page.getByLabel('Descuento % de Agua 500 ml')).toHaveValue('10');
  await page.getByLabel('Descuento a toda la venta %').fill('0');
  await page.getByRole('button', { name: 'Aplicar a todo' }).click();
  await expect(page.getByLabel('Descuento % de Agua 500 ml')).toHaveValue('0');
  await expect(
    page.getByRole('status').filter({ hasText: 'Caja abierta' }),
  ).not.toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('pos-desktop.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('pos-mobile.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Cobrar' }).click();

  const checkout = page.getByRole('dialog', { name: 'Cobrar venta' });
  await expect(checkout.getByText('Total a cobrar')).toBeVisible();
  await expect(checkout.getByText('S/ 5.00').first()).toBeVisible(); // 2 × 2.50, calculado por el servidor

  // El precio cambia con el cobro abierto: no se confirma y se muestra el total nuevo.
  const api = `/api/bff/organizations/${organizationId}`;
  const products = (await (
    await page.request.get(`${api}/products`)
  ).json()) as {
    items: Array<{ id: string }>;
  };
  const setPrice = async (price: string) => {
    const response = await page.request.patch(
      `${api}/products/${products.items[0]!.id}`,
      { headers: { origin: new URL(page.url()).origin }, data: { price } },
    );
    expect(response.ok()).toBe(true);
  };
  const confirm = checkout.getByRole('button', { name: 'Confirmar venta' });
  await setPrice('3.00');
  await confirm.click();
  await expect(checkout.getByText('S/ 6.00').first()).toBeVisible();
  await setPrice('2.50');
  await confirm.click();
  await expect(checkout.getByText('S/ 5.00').first()).toBeVisible();
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();

  const receipt = page.getByRole('dialog', { name: 'Recibo' });
  await expect(receipt.getByText(/Recibo V-0{7}1/)).toBeVisible();
  await expect(
    receipt.getByText(
      'Recibo interno. No es un comprobante fiscal certificado.',
    ),
  ).toBeVisible();
  // Al imprimir sale solo el ticket, con el ancho del rollo y en una sola página.
  await page.emulateMedia({ media: 'print' });
  const ticket = page.locator('.print-root');
  await expect(ticket).toBeVisible();
  await expect(receipt).not.toBeVisible();
  expect((await ticket.boundingBox())!.width).toBeLessThan(280);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await ticket.screenshot({ path: testInfo.outputPath('ticket-80.png') });
  await page.emulateMedia({ media: 'screen' });
  await receipt.getByRole('button', { name: 'Cerrar' }).last().click();

  // 5. El stock se descontó y la venta aparece en el historial.
  await go(page, organizationId, 'inventory');
  await expect(page.getByRole('row', { name: /Agua 500 ml.*8/ })).toBeVisible();
  await go(page, organizationId, 'sales/history');
  await expect(page.getByRole('cell', { name: 'V-00000001' })).toBeVisible();
  await expect(
    page.getByRole('row', { name: /V-00000001/ }).getByText('Confirmada'),
  ).toBeVisible();

  // 6. Cierre de caja: esperado = 100 + 5 = 105; se cuentan 104.50 → diferencia visible.
  await go(page, organizationId, 'cash');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(
    page.getByText(/Efectivo esperado:\s*S\/\s*105\.00/),
  ).toBeVisible();
  await page.getByLabel('Efectivo contado').fill('104.50');
  await expect(page.getByText(/-S\/\s*0\.50|S\/\s*-0\.50/)).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar caja' }).click();
  await expect(
    page.getByText('Cerrada', { exact: true }).first(),
  ).toBeVisible();

  // 7. Reportes y panel concilian con lo vendido.
  await go(page, organizationId, 'reports');
  await expect(page.getByText('Ventas netas')).toBeVisible();
  await go(page, organizationId, 'dashboard');
  await expect(page.getByText('Número de ventas')).toBeVisible();
  await expect(page.getByRole('img', { name: /Agua 500 ml/ })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('dashboard-with-sales.png'),
    fullPage: true,
  });

  // Ganancia: 2 × (2.50 − 1.00).
  await go(page, organizationId, 'reports');
  await expect(page.getByText('Ganancia', { exact: true })).toBeVisible();
  // Sin gastos registrados, la neta coincide con la ganancia.
  await expect(page.getByText('Ganancia neta', { exact: true })).toBeVisible();
  await expect(page.getByText('S/ 3.00')).toHaveCount(2);

  // Importación: un error no crea nada; el archivo corregido se importa completo.
  await go(page, organizationId, 'products');
  await page.getByRole('button', { name: 'Importar' }).click();
  const importer = page.getByRole('dialog', { name: 'Importar productos' });
  const upload = (sku: string) =>
    importer.getByLabel('Archivo CSV').setInputFiles({
      name: 'productos.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        `nombre;sku;costo;precio;stock_inicial\nGalleta;${sku};0,50;1,00;24\n`,
      ),
    });
  await upload('AGUA-500');
  await importer.getByRole('button', { name: 'Importar' }).click();
  await expect(importer.getByText(/Fila 2: el SKU AGUA-500/)).toBeVisible();
  await upload('GALLETA-1');
  await importer.getByRole('button', { name: 'Importar' }).click();
  await expect(importer).not.toBeVisible();
  await expect(page.getByText('GALLETA-1')).toBeVisible();

  await go(page, organizationId, 'inventory');
  await page.getByRole('tab', { name: 'Qué comprar' }).click();
  await expect(page.getByText('No hace falta comprar')).toBeVisible();

  // Presentación: un paquete de 6 con su propio precio y el mismo stock.
  await go(page, organizationId, 'products');
  await page
    .getByRole('row', { name: /Galleta/ })
    .getByRole('button', { name: /Variantes/ })
    .click();
  const variants = page.getByRole('dialog', { name: /Variantes de Galleta/ });
  await variants.getByRole('button', { name: 'Presentaciones' }).click();
  await variants.getByLabel('Nombre (p. ej. Caja x12)').fill('Paquete x6');
  await variants.getByLabel('Unidades que contiene').fill('6');
  await variants.getByLabel('Precio de la presentación').fill('5.00');
  await variants.getByRole('button', { name: 'Agregar presentación' }).click();
  await expect(variants.getByText(/6 unidades/)).toBeVisible();

  // Cliente y venta al fiado del paquete.
  await go(page, organizationId, 'customers');
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  await page.getByLabel('Nombre').fill('Vecino Fiado');
  await page.getByRole('checkbox', { name: /autoriza/ }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: /Vecino Fiado/ })).toBeVisible();

  await go(page, organizationId, 'sales');
  await page.getByRole('button', { name: 'Abrir caja' }).first().click();
  await choose(page, 'Punto de caja', 1);
  await page.getByLabel('Fondo inicial').fill('50.00');
  await page.getByRole('button', { name: 'Abrir caja' }).last().click();
  await page.getByLabel('Buscar artículo').fill('GALLETA');
  await page.getByRole('button', { name: /Paquete x6/ }).click();
  await choose(page, 'Cliente (opcional)', 'Vecino Fiado');
  await page.getByRole('button', { name: 'Cobrar' }).click();
  await checkout.getByRole('checkbox').check();
  await expect(checkout.getByText('Quedará al fiado: S/ 5.00')).toBeVisible();
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();
  await expect(receipt.getByText('Al fiado').first()).toBeVisible();
  await receipt.getByRole('button', { name: 'Cerrar' }).last().click();

  // Abono parcial desde la cuenta del cliente.
  await go(page, organizationId, 'customers');
  await page.getByRole('button', { name: 'Cuenta' }).click();
  const statement = page.getByRole('dialog', {
    name: 'Cuenta de Vecino Fiado',
  });
  await expect(statement.getByText('Debe S/ 5.00')).toBeVisible();
  await statement.getByLabel('Importe del abono').fill('2.00');
  await statement.getByRole('button', { name: 'Registrar abono' }).click();
  await expect(statement.getByText('Debe S/ 3.00')).toBeVisible();

  // Recibo del abono: sale solo, como ticket.
  await statement.getByRole('button', { name: 'Recibo' }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.print-root')).toContainText('Recibo de abono');
  await expect(page.locator('.print-root')).toContainText('Vecino Fiado');
  await expect(statement).not.toBeVisible();
  await page.emulateMedia({ media: 'screen' });
  await statement.getByRole('button', { name: 'Volver' }).click();

  // Anulación: vuelve la deuda completa y queda el rastro.
  await statement.getByRole('button', { name: 'Anular' }).click();
  await statement.getByLabel('Motivo de la anulación').fill('Importe errado');
  await statement.getByRole('button', { name: 'Confirmar anulación' }).click();
  await expect(statement.getByText('Debe S/ 5.00')).toBeVisible();
  await expect(statement.getByText('Anulado', { exact: true })).toBeVisible();
  await go(page, organizationId, 'inventory');
  await expect(page.getByRole('row', { name: /Galleta.*18/ })).toBeVisible();

  // Compra de un paquete de 6: entran 6 unidades (18 → 24).
  await go(page, organizationId, 'purchases');
  await page.getByRole('button', { name: 'Nueva orden de compra' }).click();
  await choose(page, 'Proveedor', 'Distribuidora Sur', true);
  await choose(page, 'Almacén de destino', 'Principal');
  await page.getByLabel('Buscar artículo').fill('GALLETA');
  await page.getByRole('button', { name: /Paquete x6/ }).click();
  await expect(
    page.getByLabel('Costo unitario de Galleta (Paquete x6)'),
  ).toHaveValue('3');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const packOrder = page.getByRole('row', { name: /Borrador/ });
  await packOrder.getByRole('button', { name: 'Enviar' }).click();
  await page.getByRole('button', { name: 'Recibir' }).click();
  await page.getByLabel(/Compra al crédito/).check();
  await expect(page.getByLabel('Pagar antes del')).toBeVisible();
  await page.getByRole('button', { name: 'Registrar recepción' }).click();
  await expect(page.getByRole('button', { name: 'Recibir' })).toHaveCount(0);

  // La compra quedó debiéndose; se paga desde la cuenta del proveedor.
  await page.getByRole('tab', { name: 'Proveedores' }).click();
  const payables = page.getByRole('region', { name: 'Cuentas por pagar' });
  await expect(payables).toContainText('Por pagar a proveedores: S/ 3.00');
  await expect(payables).toContainText('Distribuidora Sur');
  await expect(payables).toContainText('vence hoy');
  await page.getByRole('button', { name: 'Cuenta' }).click();
  const debt = page.getByRole('dialog', {
    name: 'Cuenta con Distribuidora Sur',
  });
  await expect(debt.getByText('Le debes S/ 3.00')).toBeVisible();
  await debt.getByLabel('Importe del pago').fill('1.00');
  await debt.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(debt.getByText('Le debes S/ 2.00')).toBeVisible();
  await expect(payables).toContainText('Por pagar a proveedores: S/ 2.00');
  await go(page, organizationId, 'inventory');
  await expect(page.getByRole('row', { name: /Galleta.*24/ })).toBeVisible();

  // Precio por mayor: desde 5 unidades, 0.80.
  await go(page, organizationId, 'products');
  await page
    .getByRole('row', { name: /Galleta/ })
    .getByRole('button', { name: /Variantes/ })
    .click();
  await variants.getByRole('button', { name: 'Editar' }).click();
  await variants.getByLabel('Precio por mayor (opcional)').fill('0.80');
  await variants.getByLabel('Desde cuántas unidades').fill('5');
  await variants.getByRole('button', { name: 'Guardar variante' }).click();
  await expect(
    variants.getByRole('button', { name: 'Agregar variante' }),
  ).toBeVisible();

  // Etiquetas: se dibujan tantas como se pidan.
  await go(page, organizationId, 'products');
  await page.getByRole('button', { name: 'Etiquetas' }).click();
  const labels = page.getByRole('dialog', { name: 'Etiquetas con código' });
  await labels.getByLabel('Buscar artículo').fill('GALLETA');
  await labels.getByRole('button', { name: /^Galleta GALLETA-1/ }).click();
  await labels.getByLabel('Etiquetas de Galleta').fill('3');
  const bars = labels.getByRole('img', { name: /^Código / });
  await expect(bars).toHaveCount(3);
  // La librería dibujó barras de verdad, no un SVG vacío.
  expect(await bars.first().locator('rect').count()).toBeGreaterThan(10);

  // Cotización con ese precio; luego pasa al carrito.
  await go(page, organizationId, 'sales');
  await page.getByLabel('Buscar artículo').fill('GALLETA');
  await page.getByRole('button', { name: /^Galleta GALLETA-1/ }).click();
  await page.getByLabel('Cantidad de Galleta').fill('5');
  await expect(page.getByText('(por mayor)')).toBeVisible();
  await page.getByRole('button', { name: 'Cotizar' }).click();
  const quote = page.getByRole('dialog', { name: 'Cotizaciones' });
  await expect(quote.getByText(/Cotización C-0{7}1/)).toBeVisible();
  await expect(quote.getByText('S/ 4.00').first()).toBeVisible();
  // Sin cliente no hay a quién mandarla por WhatsApp; en la lista figura vigente.
  await expect(
    quote.getByRole('button', { name: 'Enviar por WhatsApp' }),
  ).toHaveCount(0);
  await quote.getByRole('button', { name: 'Ver todas' }).click();
  await expect(quote.getByText('Vigente')).toBeVisible();
  await quote.getByRole('button', { name: 'Abrir' }).click();
  await quote.getByRole('button', { name: 'Pasar al carrito' }).click();
  await expect(page.getByLabel('Cantidad de Galleta')).toHaveValue(/^5/);

  // Cambio de precios en bloque, con vista previa.
  await go(page, organizationId, 'products');
  await page.getByRole('button', { name: 'Cambiar precios' }).click();
  const bulk = page.getByRole('dialog', { name: 'Cambiar precios en bloque' });
  await bulk.getByLabel('Porcentaje (+ sube, − baja)').fill('20');
  await bulk.getByRole('button', { name: 'Ver cambios' }).click();
  await bulk.getByRole('button', { name: /^Aplicar a 2$/ }).click();
  await expect(bulk).not.toBeVisible();
  await expect(page.getByRole('row', { name: /Agua.*3\.00/ })).toBeVisible();

  // Conteo: hay menos galletas de las que dice el sistema.
  await go(page, organizationId, 'inventory');
  await page.getByRole('tab', { name: 'Conteo' }).click();
  await page.getByLabel('Buscar artículo').fill('GALLETA');
  await page.getByRole('button', { name: /^Galleta GALLETA-1/ }).click();
  await page.getByLabel('Contado de Galleta').fill('20');
  await page.getByRole('button', { name: 'Guardar conteo' }).click();
  await expect(page.getByText('Solo se ajustan los artículos')).toBeVisible();
  await page.getByRole('tab', { name: 'Existencias' }).click();
  await expect(page.getByRole('row', { name: /Galleta.*20/ })).toBeVisible();

  // Devolución al proveedor: entran 2 aguas al crédito y se devuelven (stock neto 0).
  await go(page, organizationId, 'purchases');
  await page.getByRole('button', { name: 'Nueva orden de compra' }).click();
  await choose(page, 'Proveedor', 'Distribuidora Sur', true);
  await choose(page, 'Almacén de destino', 'Principal');
  await page.getByLabel('Buscar artículo').fill('AGUA');
  await page.getByRole('button', { name: /Agua 500 ml/ }).click();
  await page.getByLabel('Cantidad de Agua 500 ml').fill('2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  const fresh = page.getByRole('row').nth(1); // la más reciente va primero
  await fresh.getByRole('button', { name: 'Enviar' }).click();
  await fresh.getByRole('button', { name: 'Recibir' }).click();
  await page.getByLabel(/Compra al crédito/).check();
  await page.getByRole('button', { name: 'Registrar recepción' }).click();
  await fresh.getByRole('button', { name: 'Devolver' }).click();
  const giveBack = page.getByRole('dialog', { name: 'Devolver al proveedor' });
  await giveBack.getByLabel(/Cantidad a devolver de/).fill('2');
  await giveBack.getByLabel('Motivo').fill('Botellas dañadas');
  await giveBack.getByRole('button', { name: 'Registrar devolución' }).click();
  await expect(giveBack).toBeHidden();
  await page.getByRole('tab', { name: 'Proveedores' }).click();
  await page.getByRole('button', { name: 'Cuenta' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Cuenta con Distribuidora Sur' })
      .getByText(/Devolución · Botellas dañadas/),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // Favorito: aparece como botón en la venta y se agrega con un toque.
  await go(page, organizationId, 'products');
  await page
    .getByRole('row', { name: /Galleta/ })
    .getByRole('button', { name: /Variantes/ })
    .click();
  await variants.getByRole('button', { name: /Favorito/ }).click();
  await expect(
    variants.getByRole('button', { name: /Favorito/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await go(page, organizationId, 'sales');
  const quick = page.getByRole('region', { name: 'Favoritos' });
  await quick.getByRole('button', { name: /Galleta/ }).click();
  await expect(page.getByLabel('Cantidad de Galleta')).toBeVisible();

  // Reporte por producto.
  await go(page, organizationId, 'reports');
  await page.getByRole('tab', { name: 'Productos' }).click();
  await expect(
    page.getByRole('heading', { name: 'Los que más ganancia dejan' }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: /Galleta/ }).first(),
  ).toBeVisible();
  // Análisis ABC: lo vendido aparece con su clase, rotación y días de stock.
  await expect(
    page.getByRole('heading', { name: 'Análisis ABC' }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Días de stock' }),
  ).toBeVisible();
  await expect(page.getByText('A', { exact: true }).first()).toBeVisible();

  // Gasto fijo: se anota y se registra una vez en el mes.
  await go(page, organizationId, 'expenses');
  await page.getByRole('button', { name: 'Agregar gasto fijo' }).click();
  await page.getByLabel('Concepto').fill('Alquiler del local');
  await page.getByLabel('Importe mensual').fill('300');
  await page.getByRole('button', { name: 'Guardar gasto fijo' }).click();
  const fixed = page.getByRole('region', { name: 'Gastos fijos' });
  await fixed.getByRole('button', { name: 'Registrar' }).click();
  await page.getByRole('button', { name: 'Confirmar gasto' }).click();
  await expect(fixed.getByText('Registrado este mes')).toBeVisible();

  // Promoción: llevando 3 galletas paga 2.00.
  await go(page, organizationId, 'products');
  await page
    .getByRole('row', { name: /Galleta/ })
    .getByRole('button', { name: /Variantes/ })
    .click();
  await variants.getByRole('button', { name: 'Editar' }).click();
  await variants.getByLabel('Promoción: llevando (opcional)').fill('3');
  await variants.getByLabel('Paga en total').fill('2.00');
  await variants.getByRole('button', { name: 'Guardar variante' }).click();
  await expect(
    variants.getByRole('button', { name: 'Agregar variante' }),
  ).toBeVisible();
  await go(page, organizationId, 'sales');
  await page.getByLabel('Buscar artículo').fill('GALLETA');
  await page.getByRole('button', { name: /^Galleta GALLETA-1/ }).click();
  await page.getByLabel('Cantidad de Galleta').fill('3');
  await expect(page.getByText(/Promo: 3 por/)).toBeVisible();
  await page.getByRole('button', { name: 'Cobrar' }).click();
  await expect(checkout.getByText('S/ 2.00').first()).toBeVisible();
  await checkout.getByRole('button', { name: 'Confirmar venta' }).click();
  await expect(receipt).toBeVisible();
  await receipt.getByRole('button', { name: 'Cerrar' }).last().click();

  // Vencimiento anotado a mano: aparece en la lista y en el resumen del día.
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await go(page, organizationId, 'inventory');
  await page.getByRole('tab', { name: 'Vencimientos' }).click();
  await page.getByRole('button', { name: 'Anotar vencimiento' }).click();
  const expiry = page.getByRole('dialog', { name: 'Anotar vencimiento' });
  await expiry.getByLabel('Buscar artículo').fill('GALLETA');
  await expiry.getByRole('button', { name: /^Galleta GALLETA-1/ }).click();
  await expiry.getByLabel('Cantidad').fill('4');
  await expiry.getByLabel('Vence el').fill(soon);
  await expiry.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    page.getByRole('row', { name: /Galleta.*Por vencer.*4/ }),
  ).toBeVisible();

  await go(page, organizationId, 'reports');
  await page.getByRole('tab', { name: 'Resumen del día' }).click();
  await expect(
    page.getByRole('heading', { name: 'Cómo te pagaron' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Vence en los próximos 7 días' }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('day-summary.png'),
    fullPage: true,
  });

  await go(page, organizationId, 'inventory');
  await page.getByRole('tab', { name: 'Vencimientos' }).click();
  // Dar de baja el lote: sale del inventario como merma y deja de avisar.
  await page.getByRole('button', { name: 'Dar de baja Galleta' }).click();
  const writeOff = page.getByRole('dialog', {
    name: 'Dar de baja por vencimiento',
  });
  await expect(writeOff).toContainText('Saldrán del inventario como merma');
  await writeOff.getByRole('button', { name: 'Dar de baja' }).click();
  await expect(writeOff).toBeHidden();
  await expect(
    page.getByRole('row', { name: /Galleta.*Por vencer/ }),
  ).toHaveCount(0);

  // 8. Cerrar sesión descarta la cookie y protege las rutas.
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.getByRole('button', { name: 'Sí, salir' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(`/${organizationId}/dashboard`);
  await expect(page).toHaveURL(/\/login$/);

  expect(pageErrors, 'errores no controlados en el navegador').toEqual([]);
});
