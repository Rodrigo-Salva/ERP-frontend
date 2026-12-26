import { expect, test } from '@playwright/test';
import { submitStoreRegistration } from '../support/register';

/**
 * Datos personales: el dueño descarga todo lo que se guarda de un cliente y luego borra su
 * identidad; el cliente deja de aparecer y su ficha queda como anónima.
 */
const unique = Date.now().toString(36);
const password = 'clave-e2e-solo-pruebas-2026';

test('descarga y borra los datos personales de un cliente', async ({
  page,
}) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Privacidad');
  await page.getByLabel('Correo').fill(`privacidad-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Privada ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;

  const created = await page.request.post(`${api}/customers`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      name: 'Rosa Huamán',
      email: 'rosa@example.test',
      phone: '987000111',
      consent: true,
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id } = (await created.json()) as { id: string };

  await page.goto(`/${org}/customers`);
  await expect(page.getByRole('cell', { name: /Rosa Huamán/ })).toBeVisible();
  await page.getByRole('button', { name: 'Compras' }).click();
  const profile = page.getByRole('dialog', { name: /Compras de Rosa Huamán/ });

  // Descarga: un JSON con lo que se guarda de la persona.
  const download = page.waitForEvent('download');
  await profile.getByRole('button', { name: /Descargar sus datos/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`datos-cliente-${id}.json`);
  const path = await file.path();
  const { readFile } = await import('node:fs/promises');
  const exported = JSON.parse(await readFile(path, 'utf-8')) as {
    customer: { name: string; phone: string };
  };
  expect(exported.customer).toMatchObject({
    name: 'Rosa Huamán',
    phone: '987000111',
  });

  // Borrado: exige un motivo y deja la ficha anónima.
  await profile.getByRole('button', { name: /Borrar sus datos/ }).click();
  const erase = page.getByRole('dialog', { name: 'Borrar datos personales' });
  await erase.getByRole('button', { name: 'Borrar datos' }).click();
  await expect(erase).toBeVisible(); // sin motivo no avanza
  await erase.getByLabel(/Motivo/).fill('Lo pidió la clienta');
  await erase.getByRole('button', { name: 'Borrar datos' }).click();
  await expect(erase).toBeHidden();
  await expect(page.getByRole('cell', { name: /Rosa Huamán/ })).toHaveCount(0);

  const row = (await (
    await page.request.get(`${api}/customers?status=archived`)
  ).json()) as {
    items: Array<{ id: string; name: string; phone: string | null }>;
  };
  expect(row.items.find((c) => c.id === id)).toMatchObject({
    name: 'Cliente anónimo',
    phone: null,
  });
});

test('une dos fichas del mismo cliente', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Tu nombre').fill('Dueño Unir');
  await page.getByLabel('Correo').fill(`unir-${unique}@example.test`);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Nombre de la tienda').fill(`Unir ${unique}`);
  await page.getByLabel('Moneda').fill('PEN');
  await page.getByLabel('Idioma / región').fill('es-PE');
  await page.getByLabel('Zona horaria').fill('America/Lima');
  await submitStoreRegistration(page);
  const org = page.url().match(/\/([0-9a-f-]{36})\/dashboard/)![1]!;
  const api = `/api/bff/organizations/${org}`;
  const headers = { Origin: 'http://localhost:5174' };

  for (const data of [
    { name: 'Pedro Duplicado', phone: '955111222', consent: true },
    { name: 'Pedro Principal', consent: true },
  ]) {
    const res = await page.request.post(`${api}/customers`, { headers, data });
    expect(res.ok(), await res.text()).toBe(true);
  }

  await page.goto(`/${org}/customers`);
  await page
    .getByRole('row', { name: /Pedro Duplicado/ })
    .getByRole('button', { name: 'Compras' })
    .click();
  await page
    .getByRole('dialog', { name: /Compras de Pedro Duplicado/ })
    .getByRole('button', { name: /Unir con otro cliente/ })
    .click();
  const merge = page.getByRole('dialog', { name: 'Unir con otro cliente' });
  await merge.getByLabel('Buscar el cliente que se queda').fill('Principal');
  await merge.getByRole('radio', { name: /Pedro Principal/ }).check();
  await merge.getByRole('button', { name: 'Unir clientes' }).click();
  await expect(merge).toBeHidden();

  await expect(page.getByRole('cell', { name: /Pedro Duplicado/ })).toHaveCount(
    0,
  );
  const kept = (await (
    await page.request.get(`${api}/customers?q=Principal`)
  ).json()) as { items: Array<{ phone: string | null }> };
  expect(kept.items[0]?.phone).toBe('955111222');
});
