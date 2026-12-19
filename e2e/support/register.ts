import { expect, type Page } from '@playwright/test';

/**
 * Envía el formulario «Crear tienda». El registro está limitado a 5 por minuto en todo el
 * servidor de pruebas: si otra prueba lo agotó, se espera a que se renueve y se reintenta.
 */
export async function submitStoreRegistration(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Crear tienda' }).click();
  const reached = await page
    .waitForURL(/\/[0-9a-f-]{36}\/dashboard$/, { timeout: 6_000 })
    .then(() => true)
    .catch(() => false);
  if (!reached) {
    await page.waitForTimeout(61_000);
    await page.getByRole('button', { name: 'Crear tienda' }).click();
  }
  await expect(page).toHaveURL(/\/[0-9a-f-]{36}\/dashboard$/);
}
