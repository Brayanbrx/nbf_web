import { expect, test } from '@playwright/test';
import { fill, linkFromEmail, unique } from './support';

test('un cliente crea su cuenta, la confirma, guarda direcciones y recupera su contraseña', async ({
  page,
}, info) => {
  test.slow();
  const email = `${unique('cliente', info)}@saludplena.test`;
  const password = 'mi primera frase larga';
  const newPassword = 'mi segunda frase larga';
  const login = async (value: string) => {
    await page.goto('/iniciar-sesion');
    await fill(page.getByLabel('Correo'), email);
    await fill(page.getByLabel('Contraseña', { exact: true }), value);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  };

  // Registro y aviso si intenta entrar sin confirmar.
  await page.goto('/registro');
  await fill(page.getByLabel('Nombre'), 'Cliente de Prueba');
  await fill(page.getByLabel('Correo'), email);
  await fill(page.getByLabel('Contraseña', { exact: true }), password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await login(password);
  await expect(page.getByRole('alert')).toContainText('Confirma tu correo');
  await expect(page.getByRole('button', { name: 'Enviar otro enlace' })).toBeVisible();

  // Confirmación: el token desaparece de la barra de direcciones y solo vale una vez.
  const verification = await linkFromEmail(page.request, email, 'Confirma tu correo');
  await page.goto(verification);
  await expect(page.getByRole('heading', { name: 'Confirma tu correo' })).toBeVisible();
  expect(page.url()).not.toContain('token');
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await page.goto('/');
  await page.goto(verification);
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Este enlace no sirve' })).toBeVisible();

  // Datos propios.
  await login(password);
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await fill(page.getByLabel('Teléfono'), '70000000');
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByText('Datos guardados.')).toBeVisible();
  await page.getByRole('button', { name: 'Añadir dirección' }).click();
  await fill(page.getByLabel('Nombre de la dirección'), 'Casa');
  await fill(page.getByLabel('Ciudad'), 'Santa Cruz');
  await fill(page.getByLabel('Zona, calle y número'), 'Calle de prueba 123');
  await page.getByRole('button', { name: 'Guardar dirección' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Casa' })).toContainText(
    'Predeterminada',
  );

  // Una cuenta de cliente no tiene ningún permiso del panel.
  for (const path of ['/api/v1/admin/users', '/api/v1/admin/roles', '/api/v1/auth/me']) {
    expect((await page.request.get(path)).status(), path).toBe(403);
  }
  await page.goto('/admin/');
  await expect(page).toHaveURL(/\/admin\/iniciar-sesion$/);

  // Recuperación: cierra la sesión abierta y la contraseña anterior deja de valer.
  await page.goto('/recuperar-contrasena');
  await fill(page.getByLabel('Correo'), email);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.goto(await linkFromEmail(page.request, email, 'Restablece tu contraseña'));
  await fill(page.getByLabel('Contraseña nueva', { exact: true }), newPassword);
  await fill(page.getByLabel('Repite la contraseña nueva', { exact: true }), 'otra distinta');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible();
  await fill(page.getByLabel('Repite la contraseña nueva', { exact: true }), newPassword);
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'Contraseña cambiada' })).toBeVisible();
  expect((await page.request.get('/api/v1/customer/me')).status()).toBe(401);
  await login(password);
  await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos.');
  await login(newPassword);
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await expect(page.getByText('Calle de prueba 123, Santa Cruz')).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/mi-cuenta');
  await expect(page).toHaveURL(/\/iniciar-sesion\?volver=%2Fmi-cuenta$/);
});

test('las páginas de cuenta no se guardan en caché, no se indexan ni llevan datos en el HTML', async ({
  request,
}) => {
  for (const path of ['/mi-cuenta', '/iniciar-sesion', '/registro', '/restablecer-contrasena']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['cache-control'], path).toBe('no-store');
    expect(response.headers()['x-robots-tag'], path).toContain('noindex');
    expect(await response.text(), path).not.toContain('<h1');
  }
});
