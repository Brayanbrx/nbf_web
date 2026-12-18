import { expect, test } from '@playwright/test';

/** Smoke tests de F1: SSR, API bajo el mismo origen, panel CSR y superficie mínima expuesta. */

test.describe('Tienda (SSR)', () => {
  test('el HTML inicial ya trae idioma, metadatos y datos de la API, sin JavaScript', async ({ request }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('<html lang="es-BO"');
    expect(html).toContain('<title>Salud Plena Bolivia | Suplementos y bienestar</title>');
    expect(html).toMatch(/<meta name="description" content="Salud Plena Bolivia reúne marcas/);
    // El SSR consultó la API por la red interna antes de responder:
    expect(html).toContain('data-state="up"');
  });

  test('la portada se hidrata en el navegador y muestra el estado del sistema', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estamos preparando la tienda');
    await expect(page.getByTestId('api-status')).toHaveAttribute('data-state', 'up');
    await expect(page.getByRole('img', { name: 'Salud Plena Bolivia' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('una ruta inexistente responde 404 real y no se indexa', async ({ request }) => {
    const response = await request.get('/esta-pagina-no-existe');
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain('<meta name="robots" content="noindex">');
  });
});

test.describe('API bajo el mismo origen', () => {
  test('health responde UP, sin caché y con request ID generado por el gateway', async ({ request }) => {
    const response = await request.get('/api/v1/public/system/health', {
      headers: { 'X-Request-Id': 'valor-enviado-por-el-cliente' },
    });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'UP' });
    expect(response.headers()['cache-control']).toBe('no-store');
    const requestId = response.headers()['x-request-id'];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestId).not.toBe('valor-enviado-por-el-cliente');
  });

  test('los errores usan Problem Details con code y traceId, sin trazas', async ({ request }) => {
    const response = await request.get('/api/v1/public/no-existe');
    expect(response.status()).toBe(404);
    expect(response.headers()['content-type']).toContain('application/problem+json');
    const body = await response.json();
    expect(body.code).toBe('NOT_FOUND');
    expect(body.traceId).toBe(response.headers()['x-request-id']);
    expect(JSON.stringify(body)).not.toMatch(/Exception|at bo\.saludplena/);
  });

  test('Actuator y Swagger no son accesibles desde fuera', async ({ request }) => {
    for (const path of ['/actuator/health', '/api/actuator/health', '/api/swagger-ui.html', '/api/v3/api-docs']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
    }
  });

  test('el gateway agrega cabeceras de seguridad', async ({ request }) => {
    const headers = (await request.get('/')).headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['server']).toBeUndefined();
    expect(headers['x-powered-by']).toBeUndefined();
  });
});

test.describe('Panel (CSR)', () => {
  test('carga en /admin/ y consulta la API por ruta relativa', async ({ page }) => {
    await page.goto('/admin/');
    await expect(page).toHaveTitle('Panel | Salud Plena');
    await expect(page.getByRole('heading', { name: 'Panel de administración' })).toBeVisible();
    await expect(page.getByTestId('api-status')).toContainText('Operativa');
  });

  test('una ruta profunda del panel no da 404 (fallback de SPA) y no se indexa', async ({ request }) => {
    const response = await request.get('/admin/usuarios/123');
    expect(response.status()).toBe(200);
    expect(response.headers()['x-robots-tag']).toContain('noindex');
    expect(await response.text()).toContain('<base href="/admin/">');
  });
});
