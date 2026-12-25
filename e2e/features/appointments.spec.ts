import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Citas: se crean un servicio y un profesional desde la pantalla, se agenda una cita en un
 * horario libre, ese horario deja de ofrecerse, se confirma, se reprograma y se cancela.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('agenda una cita, bloquea su horario y la lleva de confirmada a cancelada', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Citas');
  await page.getByLabel('Correo').fill(`citas-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Salón ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;

  // Un cliente de partida, por API.
  const created = await page.request.post(
    `/api/bff/organizations/${org}/customers`,
    {
      headers: { Origin: 'http://localhost:5174' },
      data: { name: 'Carla Mendoza', consent: true, phone: '988 111 222' },
    },
  );
  expect(created.ok(), await created.text()).toBe(true);

  await page.goto(`/${org}/appointments`);
  await expect(
    page.getByRole('heading', { name: 'Citas', level: 1 }),
  ).toBeVisible();

  // --- Servicio ---
  await page.getByRole('tab', { name: 'Servicios' }).click();
  await page.getByRole('button', { name: 'Nuevo servicio' }).click();
  await page.getByLabel('Nombre').fill('Corte de cabello');
  await page.getByLabel('Duración (minutos)').fill('30');
  await page.getByLabel('Precio').fill('40.00');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    page.getByRole('cell', { name: /Corte de cabello/ }),
  ).toBeVisible();
  await expect(page.getByRole('cell', { name: '30 min' })).toBeVisible();

  // --- Profesional (todos los días, para que "mañana" siempre atienda) ---
  await page.getByRole('tab', { name: 'Profesionales' }).click();
  await page.getByRole('button', { name: 'Nuevo profesional' }).click();
  await page.getByLabel('Nombre').fill('Lucía Torres');
  await page.getByLabel('Entrada (HH:MM)').fill('09:00');
  await page.getByLabel('Salida (HH:MM)').fill('13:00');
  await page.getByLabel('Dom').check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('cell', { name: /Lucía Torres/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: '09:00 – 13:00' })).toBeVisible();

  // --- Nueva cita: el día de hoy ya puede estar vencido, así que se agenda mañana ---
  await page.getByRole('tab', { name: 'Agenda' }).click();
  await page.getByRole('button', { name: 'Día siguiente' }).click();
  await page.getByRole('button', { name: 'Nueva cita' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nueva cita' });
  await dialog.getByRole('combobox', { name: 'Cliente' }).click();
  await page.getByRole('option', { name: 'Carla Mendoza' }).click();
  await dialog.getByRole('combobox', { name: 'Servicio' }).click();
  await page.getByRole('option', { name: /Corte de cabello/ }).click();
  await dialog.getByRole('combobox', { name: 'Profesional' }).click();
  await page.getByRole('option', { name: 'Lucía Torres' }).click();
  // El día arranca en el que se miraba en la agenda (mañana).
  const slots = dialog.getByRole('radiogroup', { name: 'Horarios libres' });
  await expect(slots.getByRole('radio', { name: '10:00' })).toBeVisible();
  await expect(slots.getByRole('radio', { name: '12:30' })).toBeVisible();
  await expect(slots.getByRole('radio', { name: '13:00' })).toHaveCount(0); // terminaría fuera del horario
  await slots.getByRole('radio', { name: '10:00' }).click();
  await dialog.getByRole('button', { name: 'Agendar' }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole('listitem').filter({ hasText: 'Carla Mendoza' });
  await expect(row).toContainText('10:00 – 10:30');
  await expect(row).toContainText('Por confirmar');
  await expect(row).toContainText(/40[.,]00/);

  // --- Confirmar ---
  await row.getByRole('button', { name: 'Confirmar' }).click();
  await expect(row).toContainText('Confirmada');

  // --- El horario ocupado ya no se ofrece a otra cita ---
  await page.getByRole('button', { name: 'Nueva cita' }).click();
  const second = page.getByRole('dialog', { name: 'Nueva cita' });
  await second.getByRole('combobox', { name: 'Servicio' }).click();
  await page.getByRole('option', { name: /Corte de cabello/ }).click();
  await second.getByRole('combobox', { name: 'Profesional' }).click();
  await page.getByRole('option', { name: 'Lucía Torres' }).click();
  const taken = second.getByRole('radiogroup', { name: 'Horarios libres' });
  await expect(taken.getByRole('radio', { name: '09:45' })).toHaveCount(0);
  await expect(taken.getByRole('radio', { name: '10:00' })).toHaveCount(0);
  await expect(taken.getByRole('radio', { name: '10:15' })).toHaveCount(0);
  await expect(taken.getByRole('radio', { name: '10:30' })).toBeVisible();
  await second.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Descartar cambios' }).click();
  await expect(second).toBeHidden();

  // --- Reprogramar al día siguiente de ese mismo horario libre ---
  await row.getByRole('button', { name: 'Reprogramar' }).click();
  const move = page.getByRole('dialog', { name: 'Reprogramar cita' });
  // Su propio horario actual sigue disponible para ella.
  const own = move.getByRole('radiogroup', { name: 'Horarios libres' });
  await expect(own.getByRole('radio', { name: '10:00' })).toBeVisible();
  await own.getByRole('radio', { name: '11:00' }).click();
  await move.getByRole('button', { name: 'Reprogramar' }).click();
  await expect(move).toBeHidden();
  await expect(row).toContainText('11:00 – 11:30');
  await expect(row).toContainText('Por confirmar');

  // --- Cancelar con motivo ---
  await row.getByRole('button', { name: 'Cancelar' }).click();
  const cancel = page.getByRole('dialog', { name: 'Cancelar cita' });
  await cancel.getByLabel('Motivo (opcional)').fill('Se enfermó');
  await cancel.getByRole('button', { name: 'Cancelar la cita' }).click();
  await expect(cancel).toBeHidden();
  await expect(row).toContainText('Cancelada');
  await expect(row).toContainText('Motivo: Se enfermó');

  // --- Cobrar otra cita en efectivo: sin caja abierta avisa; con caja, entra el dinero ---
  await page.getByRole('button', { name: 'Nueva cita' }).click();
  const third = page.getByRole('dialog', { name: 'Nueva cita' });
  await third.getByRole('combobox', { name: 'Cliente' }).click();
  await page.getByRole('option', { name: 'Carla Mendoza' }).click();
  await third.getByRole('combobox', { name: 'Servicio' }).click();
  await page.getByRole('option', { name: /Corte de cabello/ }).click();
  await third.getByRole('combobox', { name: 'Profesional' }).click();
  await page.getByRole('option', { name: 'Lucía Torres' }).click();
  await third
    .getByRole('radiogroup', { name: 'Horarios libres' })
    .getByRole('radio', { name: '12:00' })
    .click();
  await third.getByRole('button', { name: 'Agendar' }).click();
  await expect(third).toBeHidden();
  const paying = page
    .getByRole('listitem')
    .filter({ hasText: '12:00 – 12:30' });
  await paying.getByRole('button', { name: 'Cobrar' }).click();
  const charge = page.getByRole('dialog', { name: 'Cobrar cita' });
  await expect(charge.getByText(/abre primero una caja/)).toBeVisible();
  await page.keyboard.press('Escape');

  const registers = await page.request.get(
    `/api/bff/organizations/${org}/cash-registers`,
  );
  const register = (
    (await registers.json()) as { items: Array<{ id: string }> }
  ).items[0]!;
  const opened = await page.request.post(
    `/api/bff/organizations/${org}/cash-sessions`,
    {
      headers: {
        Origin: 'http://localhost:5174',
        'Idempotency-Key': `e2e-citas-${unique}`,
      },
      data: { cashRegisterId: register.id, opening: '0.00' },
    },
  );
  expect(opened.ok(), await opened.text()).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Día siguiente' }).click();
  await paying.getByRole('button', { name: 'Cobrar' }).click();
  await expect(charge.getByLabel('Monto recibido')).toHaveValue('');
  await expect(charge.getByLabel('Descuento (%)')).toHaveValue('');
  await charge.getByRole('button', { name: 'Cobrar' }).click();
  await expect(charge).toBeHidden();
  await expect(paying).toContainText('Atendida');
  await expect(paying).toContainText(/Cobrado S\/\s?40[.,]00 · Efectivo/);
  await expect(paying).toContainText(/Recibo [A-Z0-9-]+-\d{8}/);
  await expect(paying.getByRole('button', { name: 'Cobrar' })).toHaveCount(0);

  // El efectivo quedó en la caja.
  const session = (await (
    await page.request.get(`/api/bff/organizations/${org}/cash-sessions`)
  ).json()) as { items: Array<{ id: string }> };
  const detail = (await (
    await page.request.get(
      `/api/bff/organizations/${org}/cash-sessions/${session.items[0]!.id}`,
    )
  ).json()) as { currentExpected: string };
  expect(Number(detail.currentExpected)).toBe(40);

  // Cobrar generó una venta real, con el servicio como línea.
  const sales = (await (
    await page.request.get(`/api/bff/organizations/${org}/sales`)
  ).json()) as {
    items: Array<{
      status: string;
      total: string;
      lines: Array<{ name: string }>;
    }>;
  };
  expect(sales.items).toHaveLength(1);
  expect(sales.items[0]).toMatchObject({ status: 'CONFIRMED', total: '40' });
  expect(sales.items[0]!.lines[0]!.name).toBe('Corte de cabello');

  // El mes de la agenda se baja en Excel y en CSV.
  const csvLink = page.getByRole('link', { name: /^Citas de .* en CSV$/ });
  const exported = await page.request.get(
    (await csvLink.getAttribute('href'))!,
  );
  expect(exported.ok()).toBe(true);
  expect(await exported.text()).toContain('Carla Mendoza');
  const excelLink = page.getByRole('link', { name: /^Citas de .* en Excel$/ });
  const sheet = await page.request.get((await excelLink.getAttribute('href'))!);
  expect(sheet.headers()['content-type']).toContain('spreadsheetml');

  // El panel de inicio resume lo operativo del día y lleva a cada pantalla.
  await page.goto(`/${org}/dashboard`);
  const today = page.getByRole('region', { name: 'Hoy en tu negocio' });
  await expect(today).toBeVisible();
  await expect(today).toContainText('Citas por atender');
  await expect(today).toContainText('Pedidos por asignar');
  await expect(today).toContainText('Asistencia de hoy');
  await expect(today).toContainText('Producción de hoy');
  await today.getByRole('link', { name: /Citas por atender/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Citas', level: 1 }),
  ).toBeVisible();
});
