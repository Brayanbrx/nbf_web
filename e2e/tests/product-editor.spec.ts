import { test, expect } from '@playwright/test';

// Con la API simulada: no escribe en la base ni depende del catálogo de otra prueba.
test('página de un producto: plantilla, video, preguntas al final y guardado', async ({ page }) => {
  const product = {
    id: 'demo',
    brand: {
      id: 'b',
      name: 'Nova',
      slug: 'nova',
      status: 'PUBLISHED',
      priceCurrency: 'BOB',
      exchangeRate: '1',
    },
    name: 'Bebida',
    slug: 'bebida',
    sku: 'B-1',
    categoryId: null,
    presentation: 'POWDER',
    availability: 'AVAILABLE',
    goalIds: [],
    images: [],
    status: 'PUBLISHED',
    wasPublished: true,
    basePrice: '42.50',
    price: '42.50',
    summary: null,
    sections: [],
    version: 3,
  };
  let saved: {
    summary: string;
    version: number;
    sections: { type: string; background: string | null; videoUrl: string }[];
  } | null = null;
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = {};
    if (path.endsWith('/auth/me'))
      json = {
        fullName: 'Prueba',
        permissions: ['products.read', 'products.update'],
        mustChangePassword: false,
      };
    else if (path.endsWith('/admin/products/demo')) json = product;
    else if (path.endsWith('/admin/products/options'))
      json = { brands: [], categories: [], goals: [] };
    else if (path.endsWith('/admin/products/demo/page')) {
      saved = route.request().postDataJSON();
      json = { ...product, ...saved, version: 4 };
    } else if (path.endsWith('/public/brands/nova'))
      json = {
        theme: {
          primaryColor: '#275740',
          secondaryColor: '#1c783c',
          accentColor: '#1c783c',
          backgroundColor: '#ffffff',
          textColor: '#1a2433',
          font: 'SANS',
          radius: 'MEDIUM',
        },
      };
    else if (path.endsWith('/settings')) json = { whatsapp: null };
    await route.fulfill({ json });
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const region = (name: string) => page.getByRole('region', { name, exact: true });
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );

  await page.goto('/admin/productos/demo');
  await expect(page).toHaveURL(/\/datos$/);
  await page.getByRole('link', { name: 'Página', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Ver en la tienda' })).toHaveAttribute(
    'href',
    '/productos/bebida',
  );
  await page.getByLabel('Frase destacada').fill('Lista en segundos');
  await button('Usar plantilla inicial').click();
  await expect(page.locator('.row')).toHaveCount(3);
  await fits();

  // Una sección nueva entra antes de las preguntas, que no se mueven.
  await button('+ Añadir sección').click();
  await expect(page.locator('.choice')).toHaveCount(6);
  await button('Añadir Video de YouTube').click();
  const video = region('Video de YouTube');
  await video.getByLabel('Título', { exact: true }).fill('Míralo');
  await video.getByLabel('Enlace de YouTube').fill('https://youtu.be/aB3_-xYz901');
  await video.getByLabel('Fondo').selectOption('Color principal de la marca');
  await expect(page.locator('.row').nth(3)).toHaveAttribute('aria-label', 'Preguntas frecuentes');
  await expect(page.getByRole('button', { name: /^(Subir|Bajar) Preguntas/ })).toHaveCount(0);
  await video.getByRole('button', { name: 'Subir Video de YouTube' }).click();
  await expect(page.locator('.row').nth(1)).toHaveAttribute('aria-label', 'Video de YouTube');

  // Lo que falta se señala y se abre.
  await button('Guardar página').click();
  expect(saved).toBeNull();
  const features = region('Características');
  await features.getByLabel('Característica', { exact: true }).fill('Práctica');
  await features.getByLabel('Descripción', { exact: true }).fill('Un sobre al día.');
  await button('Guardar página').click();
  const steps = region('Paso a paso');
  await steps.getByLabel('Título del paso').fill('Abre');
  await steps.getByLabel('Instrucciones').fill('Abre el sobre.');
  await button('Guardar página').click();
  const questions = region('Preguntas frecuentes');
  await questions.getByLabel('Pregunta', { exact: true }).fill('¿A qué hora?');
  await questions.getByLabel('Respuesta', { exact: true }).fill('A la que prefieras.');
  await fits();

  await button('Vista previa').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Celular' }).click();
  await expect(dialog).toContainText('Lista en segundos');
  await expect(dialog.locator('sps-landing-block')).toHaveCount(4);
  await expect(dialog.locator('sps-landing-block').last()).toContainText('¿A qué hora?');
  await expect(dialog.getByRole('link', { name: 'Reproducir el video «Míralo»' })).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: 'Cerrar' }).click();

  await button('Guardar página').click();
  await expect(page.getByText('Página guardada.')).toBeVisible();
  expect(saved!.summary).toBe('Lista en segundos');
  expect(saved!.version).toBe(3);
  expect(saved!.sections.map((section) => section.type)).toEqual([
    'HIGHLIGHTS',
    'VIDEO',
    'STEPS',
    'FAQ',
  ]);
  expect(saved!.sections[1].background).toBe('BRAND');
  await fits();
});
