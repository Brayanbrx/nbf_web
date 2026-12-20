import { test, expect } from '@playwright/test';

test('edita el inicio, previsualiza y guarda la página sin cambiar el catálogo', async ({
  page,
}) => {
  const hero = {
    type: 'HERO',
    title: 'Mi tienda',
    body: 'Texto inicial',
    enabled: true,
    items: [],
  };
  const original = {
    heroTitle: hero.title,
    heroText: hero.body,
    theme: null,
    version: 4,
    sections: [
      hero,
      { type: 'BRANDS', enabled: true, items: [] },
      { type: 'BUY_STEPS', enabled: true, items: [] },
    ],
  };
  let saved;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let json: unknown = {};
    if (path.endsWith('/auth/me')) {
      json = {
        fullName: 'Prueba',
        permissions: ['settings.read', 'settings.update'],
        mustChangePassword: false,
      };
    } else if (path.endsWith('/admin/settings/home')) {
      if (request.method() === 'PUT') {
        saved = request.postDataJSON();
        json = { ...original, ...saved, version: 5 };
      } else json = original;
    } else if (path.endsWith('/settings')) {
      json = {
        siteName: 'Salud Plena',
        whatsapp: null,
        texts: { steps: [{ title: 'Elige', text: 'Busca tu producto' }] },
      };
    } else if (path.endsWith('/products')) {
      json = { items: [], total: 0 };
    } else if (path.endsWith('/brands')) {
      json = [
        {
          name: 'Marca de prueba',
          slug: 'prueba',
          theme: {
            primaryColor: '#123456',
            secondaryColor: '#456789',
            accentColor: '#123456',
            textColor: '#111111',
            backgroundColor: '#ffffff',
            font: 'SERIF',
            radius: 'SMALL',
          },
        },
      ];
    } else if (path.includes('/public/')) json = [];
    await route.fulfill({ json });
  });
  await page.goto('/admin/pagina-de-inicio');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const preview = page.locator('spa-home-preview');
  await expect(preview).toContainText('Mi tienda');
  await expect(preview).toContainText('Marca de prueba');
  await expect(preview).toContainText('Busca tu producto');
  await page.getByText('Colores, letra y esquinas').click();
  await page.getByLabel('Letra', { exact: true }).selectOption('SERIF');
  await page.getByLabel('Color principal', { exact: true }).fill('#456789');
  await expect(preview.locator('sps-home-layout')).toHaveCSS('font-family', /Literata/);
  await page.locator('.row .toggle').first().click();
  await page.locator('.selected').getByLabel('Título', { exact: true }).fill('Un nuevo inicio');
  await expect(preview).toContainText('Un nuevo inicio');
  await page.locator('.row .toggle').nth(1).click();
  await page.getByLabel('Visible en la tienda').uncheck();
  await expect(preview).not.toContainText('Marca de prueba');
  await button('Subir Cómo comprar').click();
  await button('+ Añadir sección').click();
  await button('Añadir Video de YouTube').click();
  await page.locator('.selected').getByLabel('Título', { exact: true }).fill('Video de prueba');
  await page.getByLabel('Enlace de YouTube').fill('https://youtu.be/aB3_-xYz901');
  await button('Vista previa').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Celular' }).click();
  await expect(dialog.locator('sps-home-layout')).toHaveCSS('max-width', '390px');
  await expect(dialog).toContainText('Video de prueba');
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await button('Guardar página').click();
  await expect(page.getByText(/Página de inicio guardada/)).toBeVisible();
  expect(saved).toMatchObject({
    version: 4,
    theme: { font: 'SERIF', primaryColor: '#456789' },
    sections: [
      { type: 'HERO', title: 'Un nuevo inicio' },
      { type: 'BUY_STEPS' },
      { type: 'BRANDS', enabled: false },
      { type: 'VIDEO', videoUrl: 'https://youtu.be/aB3_-xYz901' },
    ],
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('consulta sin permiso de edición y alterna las imágenes de portada', async ({ page }) => {
  const asset = (id: string) => ({
    id,
    originalName: id + '.png',
    image: {
      width: 1200,
      height: 600,
      sources: [{ type: 'image/png', width: 1200, height: 600, url: '/media/' + id + '.png' }],
    },
  });
  const hero = {
    type: 'HERO',
    enabled: true,
    items: [],
    title: 'Campaña',
    body: 'Nuestro catálogo',
    desktopImage: asset('ancha'),
    mobileImage: asset('alta'),
    imageAlt: 'Banner de la tienda',
  };
  await page.route('**/media/**', (route) => route.abort());
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path.endsWith('/auth/me')) {
      json = { fullName: 'Lectura', permissions: ['settings.read'], mustChangePassword: false };
    } else if (path.endsWith('/admin/settings/home')) {
      json = {
        version: 1,
        theme: null,
        heroTitle: hero.title,
        heroText: hero.body,
        sections: [hero],
      };
    } else if (path.endsWith('/settings')) {
      json = { siteName: 'Salud Plena', whatsapp: null, texts: { steps: [] } };
    } else if (path.endsWith('/products')) {
      json = { items: [], total: 0 };
    }
    await route.fulfill({ json });
  });
  await page.goto('/admin/pagina-de-inicio');
  const banner = page.locator('spa-home-preview').getByAltText('Banner de la tienda');
  await expect(banner).toHaveAttribute('src', '/media/ancha.png');
  await page.getByRole('button', { name: 'Celular', exact: true }).click();
  await expect(banner).toHaveAttribute('src', '/media/alta.png');
  await page.locator('.row .toggle').click();
  await expect(page.getByLabel('Visible en la tienda')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Guardar página' })).toHaveCount(0);
});
