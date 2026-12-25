import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Personal y sueldos: se registra un empleado, se marca su entrada y salida, se anota una falta,
 * se agrega un bono y se paga el sueldo, que aparece como gasto.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('lleva la asistencia, calcula el sueldo del mes y lo paga como gasto', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Personal');
  await page.getByLabel('Correo').fill(`personal-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Panadería ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  await page.goto(`/${org}/payroll`);
  await expect(
    page.getByRole('heading', { name: 'Personal y sueldos', level: 1 }),
  ).toBeVisible();

  // --- Empleado ---
  await page.getByRole('tab', { name: 'Personal' }).click();
  await page.getByRole('button', { name: 'Nuevo empleado' }).click();
  await page.getByLabel('Nombre').fill('Rosa Quispe');
  await page.getByLabel('Cargo').fill('Panadera');
  await page.getByLabel('Sueldo mensual').fill('3000.00');
  // Turno desde las 00:00 sin tolerancia: cualquier entrada de hoy cuenta como tardanza.
  await page.getByLabel('Entrada lunes').fill('00:00');
  await page.getByLabel('Salida lunes').fill('23:59');
  await page
    .getByRole('button', { name: 'Copiar el lunes a toda la semana' })
    .click();
  await expect(page.getByLabel('Entrada domingo')).toHaveValue('00:00');
  await page.getByLabel('Tolerancia (minutos)').fill('0');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('cell', { name: /Rosa Quispe/ })).toBeVisible();

  // --- Comisión: porcentaje y usuario vinculado (queda guardado) ---
  const rosaRow = page.getByRole('row').filter({ hasText: 'Rosa Quispe' });
  await rosaRow.getByRole('button', { name: 'Editar' }).click();
  // El formulario es alto: se baja hasta el campo antes de abrir la lista (abrirla al hacer scroll la cierra).
  const userBox = page.getByRole('combobox', { name: 'Usuario del sistema' });
  await userBox.scrollIntoViewIfNeeded();
  await userBox.click();
  await page.getByRole('option', { name: 'Dueño Personal' }).click();
  await page.getByLabel('Comisión (%)').fill('10');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByLabel('Comisión (%)')).toBeHidden();
  await rosaRow.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByLabel('Comisión (%)')).toHaveValue('10');
  await expect(
    page.getByRole('combobox', { name: 'Usuario del sistema' }),
  ).toContainText('Dueño Personal');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // --- Asistencia de hoy: entrada, salida y luego se corrige a falta ---
  await page.getByRole('tab', { name: 'Asistencia' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Rosa Quispe' });
  await expect(row).toContainText('Sin anotar');
  await row.getByRole('button', { name: /Marcar entrada/ }).click();
  await expect(row).toContainText('Presente');
  await expect(row).toContainText('Entrada');
  await expect(row).toContainText(/Tardó \d+ min/);
  await row.getByRole('button', { name: /Marcar salida/ }).click();
  await expect(row).toContainText('Salida');
  await row.getByRole('button', { name: /Faltó de/ }).click();
  await expect(row).toContainText('Faltó');

  // --- Mes en curso: se ven las cifras, pero no se paga hasta que termine ---
  await page.getByRole('tab', { name: 'Sueldos' }).click();
  await expect(page.getByText(/todavía no termina/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Pagar a Rosa/ }),
  ).toBeDisabled();

  // --- Mes anterior (con una falta anotada por API): 3000/30 = 100 de descuento ---
  const lima = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
  }).format(new Date());
  const [y, m] = lima.split('-').map(Number) as [number, number];
  const previous =
    m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const employees = (await (
    await page.request.get(`/api/bff/organizations/${org}/employees`)
  ).json()) as { items: Array<{ id: string }> };
  const marked = await page.request.post(
    `/api/bff/organizations/${org}/attendance/mark`,
    {
      headers: { Origin: 'http://localhost:5174' },
      data: {
        employeeId: employees.items[0]!.id,
        day: `${previous}-03`,
        status: 'ABSENT',
      },
    },
  );
  expect(marked.ok(), await marked.text()).toBe(true);
  await page.getByRole('button', { name: 'Mes anterior' }).click();
  const sheet = page.getByRole('row').filter({ hasText: 'Rosa Quispe' });
  await expect(sheet).toContainText('1 · ');
  await expect(sheet).toContainText(/2[.,]?900[.,]00/);

  // --- Bono de 50 ---
  await sheet.getByRole('button', { name: /Ajustes de Rosa/ }).click();
  const adjust = page.getByRole('dialog', { name: /Ajustes de Rosa Quispe/ });
  await adjust.getByLabel('Monto').fill('50');
  await adjust.getByRole('button', { name: 'Anotar ajuste' }).click();
  await expect(adjust.getByText(/Bono · /)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toContainText(/2[.,]?950[.,]00/);

  // --- Pagar ---
  await sheet.getByRole('button', { name: /Pagar a Rosa/ }).click();
  const pay = page.getByRole('dialog', { name: 'Pagar sueldo' });
  await pay.getByRole('button', { name: 'Pagar' }).click();
  await expect(pay).toBeHidden();
  await expect(sheet).toContainText('Pagado');
  await expect(sheet.getByRole('button', { name: /Pagar a Rosa/ })).toHaveCount(
    0,
  );

  // --- Boleta de pago ---
  await sheet.getByRole('button', { name: /Boleta de Rosa/ }).click();
  const slip = page.getByRole('dialog', { name: 'Boleta de pago' });
  await expect(slip.getByText('Neto pagado')).toBeVisible();
  await expect(slip).toContainText('Faltas (1 día)');
  await expect(slip).toContainText('Bono');
  await expect(slip).toContainText(/2[.,]?950[.,]00/);
  await expect(slip.getByRole('button', { name: 'Imprimir' })).toBeVisible();
  await page.keyboard.press('Escape');

  // --- La planilla se baja en CSV y en Excel ---
  const csvLink = page.getByRole('link', { name: /^Planilla de .* en CSV$/ });
  const exported = await page.request.get(
    (await csvLink.getAttribute('href'))!,
  );
  expect(exported.ok()).toBe(true);
  const csv = await exported.text();
  expect(csv).toContain('Rosa Quispe');
  expect(csv).toMatch(/2950/);
  const excelLink = page.getByRole('link', {
    name: /^Planilla de .* en Excel$/,
  });
  const book = await page.request.get((await excelLink.getAttribute('href'))!);
  expect(book.headers()['content-type']).toContain('spreadsheetml');

  // --- Quedó como gasto ---
  await page.goto(`/${org}/expenses`);
  await expect(
    page.getByText(/Sueldo \d{4}-\d{2} · Rosa Quispe/),
  ).toBeVisible();
});
