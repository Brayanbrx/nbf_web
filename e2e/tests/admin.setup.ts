import { expect, test as setup } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, bootstrapPassword, csrfHeader, fill, loginToPanel } from './support';

setup(
  'el administrador inicial debe cambiar su contraseña en el primer acceso',
  async ({ page, browser }) => {
    await loginToPanel(page, 'admin', bootstrapPassword());
    await expect(page.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();

    // Con la contraseña temporal no hay acceso a nada más, ni por la API ni por la interfaz.
    expect((await page.request.get('/api/v1/admin/users')).status()).toBe(403);
    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(/\/admin\/cambiar-contrasena$/);

    await fill(page.getByLabel('Contraseña temporal', { exact: true }), bootstrapPassword());
    await fill(page.getByLabel('Contraseña nueva', { exact: true }), adminPassword());
    await fill(page.getByLabel('Repite la contraseña nueva', { exact: true }), adminPassword());
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
    expect((await page.request.get('/api/v1/admin/users')).status()).toBe(200);

    // Sin número no hay botón de WhatsApp. El sitio guarda una sola configuración: se carga aquí, una vez.
    const settings = '/api/v1/admin/settings';
    const current = await (await page.request.get(settings)).json();
    const saved = await page.request.put(settings, {
      data: { ...current, whatsapp: '59100000000' },
      headers: await csrfHeader(page),
    });
    expect(saved.ok(), await saved.text()).toBe(true);

    // Sin QR de cobro no se puede cotizar. Es una imagen cualquiera: nadie paga aquí.
    const panel = new PanelApi(page, browser);
    const { version } = await (await page.request.get(`${settings}/orders`)).json();
    const imageId = await panel.image('QR', 400, 400, 'QR de prueba');
    await panel.send('PUT', '/settings/qr', { imageId, currentPassword: adminPassword(), version });
  },
);
