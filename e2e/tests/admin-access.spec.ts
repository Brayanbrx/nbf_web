import { expect, test } from '@playwright/test';
import { adminPassword, fill, loginToPanel, openMenu, unique } from './support';

/** Gate de F2: rol y usuario creados desde la interfaz, acceso solo a lo concedido y revocación inmediata. */
test('un rol nuevo da solo sus permisos y se puede retirar con la sesión abierta', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const roleName = unique('Consulta', info);
  const username = unique('ana', info).toLowerCase();
  const newPassword = 'una frase larga para el panel';

  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');

  // Rol con un subconjunto de permisos.
  await page.goto('/admin/roles/nuevo');
  await fill(page.getByLabel('Nombre'), roleName);
  await fill(page.getByLabel('Buscar permiso'), 'usuarios del panel');
  await page.getByRole('checkbox', { name: /users\.read/ }).check();
  await fill(page.getByLabel('Buscar permiso'), 'auditoria');
  await page.getByRole('checkbox', { name: /audit\.read/ }).check();
  await page.getByRole('button', { name: 'Crear rol' }).click();
  await expect(page.getByRole('heading', { level: 1, name: roleName })).toBeVisible();
  const roleUrl = page.url();

  // Usuario con ese rol y contraseña temporal.
  await page.goto('/admin/usuarios/nuevo');
  await fill(page.getByLabel('Nombre completo'), 'Ana de Prueba');
  await fill(page.getByLabel('Usuario', { exact: true }), username);
  await fill(page.getByLabel('Correo'), `${username}@saludplena.test`);
  await page.getByLabel('Rol').selectOption({ label: roleName });
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  const temporaryPassword = (await page.getByTestId('temporary-password').innerText()).trim();
  await page.getByRole('button', { name: 'Ya la guardé' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ana de Prueba' })).toBeVisible();
  const userUrl = page.url();

  // La persona entra en otro navegador, cambia la contraseña y ve solo lo suyo.
  const context = await browser.newContext();
  const ana = await context.newPage();
  await loginToPanel(ana, username, temporaryPassword);
  await fill(ana.getByLabel('Contraseña temporal', { exact: true }), temporaryPassword);
  await fill(ana.getByLabel('Contraseña nueva', { exact: true }), newPassword);
  await fill(ana.getByLabel('Repite la contraseña nueva', { exact: true }), newPassword);
  await ana.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(ana.getByRole('heading', { level: 1 })).toContainText('Hola, Ana');
  await expect(ana.getByRole('region', { name: 'Resumen de la tienda' })).toHaveCount(0);
  expect((await ana.request.get('/api/v1/admin/orders/summary')).status()).toBe(403);
  expect((await ana.request.get('/api/v1/admin/customers')).status()).toBe(403);
  expect((await ana.request.get('/api/v1/admin/imports/template')).status()).toBe(403);
  expect((await ana.request.get('/api/v1/admin/products/export')).status()).toBe(403);
  await openMenu(ana);
  const menu = ana.getByRole('navigation', { name: 'Panel' }).getByRole('link');
  await expect(menu).toHaveText(['Inicio', 'Usuarios', 'Auditoría']);

  await ana.goto('/admin/roles');
  await expect(ana.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeVisible();
  expect((await ana.request.get('/api/v1/admin/roles')).status()).toBe(403);
  await ana.goto('/admin/usuarios');
  await expect(ana.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
  await expect(ana.getByRole('link', { name: 'Nuevo usuario' })).toHaveCount(0);

  // Se retira un permiso con la sesión abierta: la siguiente petición ya no pasa.
  await page.goto(roleUrl);
  await page.getByRole('checkbox', { name: /users\.read/ }).uncheck();
  await page.getByRole('button', { name: 'Revisar y guardar' }).click();
  await expect(page.getByRole('dialog')).toContainText('Se quitan');
  await page.getByRole('button', { name: 'Guardar permisos' }).click();
  await expect(page.getByText('Permisos guardados.')).toBeVisible();

  await fill(ana.getByLabel(/Buscar por nombre/), 'admin');
  await ana.getByRole('button', { name: 'Buscar' }).click();
  await expect(ana.getByRole('alert')).toContainText('No tienes permiso');
  await openMenu(ana);
  await expect(menu).toHaveText(['Inicio', 'Auditoría']);

  // Se desactiva el usuario: la siguiente petición lo saca del panel.
  await page.goto(userUrl);
  await page.getByRole('button', { name: 'Desactivar usuario' }).click();
  await page.getByRole('button', { name: 'Desactivar', exact: true }).click();
  await expect(page.getByText('Usuario desactivado.')).toBeVisible();
  await menu.filter({ hasText: 'Auditoría' }).click();
  await expect(ana).toHaveURL(/\/admin\/iniciar-sesion/);
  await loginToPanel(ana, username, newPassword);
  await expect(ana.getByRole('alert')).toBeVisible();
  await context.close();

  // Cerrar sesión desde el mismo origen.
  await openMenu(page);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/admin\/iniciar-sesion$/);
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(401);
});

test('la sesión usa una cookie segura y las mutaciones exigen el token CSRF', async ({ page }) => {
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');

  const cookie = (await page.context().cookies()).find((c) => c.name === '__Host-SESSION');
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });

  const response = await page.request.post('/api/v1/auth/logout');
  expect(response.status()).toBe(403);
  expect((await response.json()).code).toBe('CSRF_INVALID');
  expect((await page.request.get('/api/v1/auth/me')).status()).toBe(200);
});

test('sin sesión, una ruta del panel lleva al acceso y luego vuelve a ella', async ({ page }) => {
  await page.goto('/admin/auditoria');
  await expect(page).toHaveURL(/\/admin\/iniciar-sesion\?volver=%2Fauditoria$/);
  await fill(page.getByLabel('Usuario o correo'), 'admin');
  await fill(page.getByLabel('Contraseña', { exact: true }), adminPassword());
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Auditoría' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Inició sesión' }).first()).toBeVisible();
});
