import { expect, test } from '@playwright/test';
import { adminPassword, loginToPanel } from './support';

test('el resumen del panel lleva a los pedidos correspondientes', async ({ page }) => {
  await loginToPanel(page, 'admin', adminPassword());
  const summary = page.getByRole('region', { name: 'Resumen de la tienda' });
  await expect(summary.getByRole('heading', { name: 'Pagos verificados' })).toBeVisible();
  await expect(summary.getByRole('heading', { name: 'Productos publicados' })).toBeVisible();
  await expect(summary.getByRole('listitem')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const reload = page.waitForResponse('**/api/v1/admin/orders/summary');
  await summary.getByRole('button', { name: 'Actualizar' }).click();
  expect((await reload).status()).toBe(200);
  await summary.getByRole('link', { name: 'Ver pedidos: solicitudes pendientes' }).click();
  await expect(page.getByLabel('Estado', { exact: true })).toHaveValue('PENDING_CONFIRMATION');
});
