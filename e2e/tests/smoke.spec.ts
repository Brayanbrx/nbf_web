import { expect, test } from '@playwright/test';

/** Smoke tests: SSR, API bajo el mismo origen, panel CSR y superficie mínima expuesta. */

test.describe('Tienda (SSR)', () => {
  test('el HTML inicial ya trae idioma, metadatos y datos de la API, sin JavaScript', async ({
    request,
  }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('<html lang="es-BO"');
    expect(html).toContain('<title>Suplementos y bienestar | Salud Plena Bolivia</title>');
    expect(html).toMatch(/<meta name="description" content="Salud Plena Bolivia reúne marcas/);
    expect(html).toContain('content="https://');
    // El SSR consultó la API por la red interna: el navegador recibe esas respuestas y no las repite.
    expect(html).toContain('"siteName":"Salud Plena Bolivia"');
  });

  test('la portada se hidrata en el navegador sin errores ni consultas repetidas', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const apiCalls: string[] = [];
    page.on('request', (sent) => {
      if (sent.url().includes('/api/')) {
        apiCalls.push(sent.url());
      }
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Salud Plena Bolivia, ir al inicio' }),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(apiCalls).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('una ruta inexistente responde 404 real y no se indexa', async ({ request }) => {
    const response = await request.get('/esta-pagina-no-existe');
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain('<meta name="robots" content="noindex, follow"');
  });
});

test.describe('API bajo el mismo origen', () => {
  test('health responde UP, sin caché y con request ID generado por el gateway', async ({
    request,
  }) => {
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
    for (const path of [
      '/actuator/health',
      '/api/actuator/health',
      '/api/swagger-ui.html',
      '/api/v3/api-docs',
    ]) {
      const response = await request.get(path);
      // Bajo /api/, las rutas desconocidas responden 401 sin revelar si existen.
      expect([401, 404], path).toContain(response.status());
    }
  });

  test('el gateway agrega cabeceras de seguridad', async ({ request }) => {
    const headers = (await request.get('/')).headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['server']).toBeUndefined();
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('la política de contenido no permite scripts ajenos ni bloquea los propios', async ({
    page,
  }) => {
    const blocked: string[] = [];
    page.on('console', (message) => {
      if (/content.security.policy/i.test(message.text())) {
        blocked.push(message.text());
      }
    });
    for (const path of ['/', '/productos', '/admin/']) {
      const response = await page.goto(path);
      const policy = response!.headers()['content-security-policy'];
      expect(policy, path).toContain("default-src 'self'");
      expect(policy, path).not.toMatch(/script-src[^;]*unsafe/);
      await page.waitForLoadState('networkidle');
    }
    expect(blocked).toEqual([]);
  });
});

test.describe('Panel (CSR)', () => {
  test('carga en /admin/ y, sin sesión, muestra el acceso', async ({ page }) => {
    await page.goto('/admin/');
    await expect(page).toHaveURL(/\/admin\/iniciar-sesion$/);
    await expect(page).toHaveTitle('Iniciar sesión | Panel Salud Plena');
    await expect(page.getByRole('heading', { name: 'Panel de administración' })).toBeVisible();
  });

  test('una ruta profunda del panel no da 404 (fallback de SPA) y no se indexa', async ({
    request,
  }) => {
    const response = await request.get('/admin/usuarios/123');
    expect(response.status()).toBe(200);
    expect(response.headers()['x-robots-tag']).toContain('noindex');
    expect(await response.text()).toContain('<base href="/admin/">');
  });
});
