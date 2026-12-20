import { test, expect } from '@playwright/test';

// El panel puede probarse sin escribir en la base ni depender del catálogo de otra prueba.
test('editor de marca adaptable, vista previa y guardado de secciones', async ({ page }) => {
  const brand = {
    id: 'demo',
    name: 'Nova',
    slug: 'nova',
    tagline: 'Conoce nuestros productos',
    description: 'Historia de la marca',
    status: 'PUBLISHED',
    version: 1,
    priceCurrency: 'BOB',
    logo: null,
    sections: [],
    theme: {
      primaryColor: '#275740',
      secondaryColor: '#1c783c',
      accentColor: '#1c783c',
      backgroundColor: '#ffffff',
      textColor: '#1a2433',
      font: 'SANS',
      radius: 'MEDIUM',
      checks: [],
    },
  };
  const product = {
    slug: 'ejemplo',
    name: 'Producto de muestra',
    price: '42.50',
    image: null,
    imageAlt: '',
  };
  let saved: { type: string; enabled: boolean }[] = [];
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    let json: unknown = {};
    if (path.endsWith('/auth/me'))
      json = {
        fullName: 'Prueba',
        permissions: ['brands.read', 'brands.update'],
        mustChangePassword: false,
      };
    else if (path.endsWith('/admin/brands/demo')) json = brand;
    else if (path.endsWith('/admin/brands/demo/sections')) {
      saved = route.request().postDataJSON().sections;
      json = { ...brand, sections: saved, version: 2 };
    } else if (path.endsWith('/featured-products')) json = [product];
    else if (path.endsWith('/products')) json = { items: [product] };
    else if (path.endsWith('/bundles')) json = [];
    else if (path.endsWith('/settings')) json = { whatsapp: null };
    await route.fulfill({ json });
  });
  await page.goto('/admin/marcas/demo/secciones');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  await expect(button('Usar plantilla inicial')).toBeVisible();
  await expect(page.locator('spa-brand-preview')).toContainText('Bs 42,50');
  await expect(page.locator('.choice')).toHaveCount(13);
  await fits();
  await button('Usar plantilla inicial').click();
  await expect(page.locator('.row')).toHaveCount(4);
  await fits();
  await button('+ Añadir sección').click();
  await button('Añadir Paso a paso').click();
  await page
    .getByRole('region', { name: 'Paso a paso' })
    .getByLabel('Título', { exact: true })
    .fill('Cómo comprar');
  await page.getByLabel('Título del paso', { exact: true }).fill('Elige');
  await page.getByLabel('Instrucciones', { exact: true }).fill('Revisa los productos disponibles.');
  await button('Duplicar sección').click();
  await expect(page.locator('.row')).toHaveCount(6);
  await page.getByLabel('Visible en la tienda').uncheck();
  await page.locator('.selected').getByRole('button', { name: 'Subir Paso a paso' }).click();
  await expect(page.locator('.row').nth(4)).toHaveClass(/selected/);
  await fits();
  await button('Quitar sección').click();
  await expect(page.locator('.row')).toHaveCount(5);
  await button('Deshacer').click();
  await expect(page.locator('.row')).toHaveCount(6);
  await button('+ Añadir sección').click();
  await button('Añadir Video de YouTube').click();
  const video = page.getByRole('region', { name: 'Video de YouTube' });
  await video.getByLabel('Título', { exact: true }).fill('Conócenos');
  const link = video.getByLabel('Enlace de YouTube');
  await link.fill('https://www.youtube.com/@canal');
  await link.blur();
  await expect(video).toContainText('no el de un canal o una lista');
  await link.fill('https://youtu.be/aB3_-xYz901?si=x');
  await expect(video).not.toContainText('no el de un canal o una lista');
  await fits();
  await button('Vista previa').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Celular' }).click();
  await expect(dialog.locator('[data-kind="STEPS"]')).toHaveCount(1);
  await expect(dialog).toContainText('Cómo comprar');
  await expect(dialog.getByRole('button', { name: 'Celular' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(
    await dialog
      .locator('section[aria-label="Página de la marca"]')
      .evaluate((el) => el.clientWidth),
  ).toBeLessThanOrEqual(390);
  await expect(
    dialog.getByRole('link', { name: 'Reproducir el video «Conócenos»' }),
  ).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await button('Guardar secciones').click();
  await expect(page.getByText('Secciones guardadas.')).toBeVisible();
  expect(saved.map((s) => s.type)).toEqual([
    'HERO',
    'FEATURED',
    'STORY',
    'CONTACT',
    'STEPS',
    'STEPS',
    'VIDEO',
  ]);
  expect(saved[4].enabled).toBe(false);
  await fits();
});
