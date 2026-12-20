import { expect, test } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, loginToPanel, unique } from './support';

/** F5: identidad de marca, plantilla de página y navegación pública. */

const THEME = {
  secondaryColor: '#444444',
  accentColor: '#f2c14e',
  backgroundColor: '#ffffff',
  textColor: '#222222',
  radius: 'NONE',
  faviconId: null,
};
const SECTION = { buttonLabel: null, imageAlt: null, desktopImageId: null, mobileImageId: null };

test('una marca creada solo con el panel tiene su página y viste el catálogo', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
  const panel = new PanelApi(page, browser);
  const id = unique('', info).slice(1);
  const [violet, orange] = await Promise.all(
    [
      { name: `Violeta ${id}`, slug: `violeta-${id}`, primaryColor: '#5b2a86', font: 'SERIF' },
      { name: `Naranja ${id}`, slug: `naranja-${id}`, primaryColor: '#b3470f', font: 'SANS' },
    ].map(async ({ name, slug, primaryColor, font }) => {
      let brand = await panel.send('POST', '/brands', { name, slug, priceCurrency: 'BOB' });
      brand = await panel.send('PUT', `/brands/${brand.id}/theme`, {
        theme: { ...THEME, primaryColor, font },
        version: brand.version,
      });
      brand = await panel.send('PUT', `/brands/${brand.id}/sections`, {
        sections: [
          { ...SECTION, type: 'HERO', title: `Portada ${name}`, body: null, items: [] },
          {
            ...SECTION,
            type: 'FAQ',
            title: 'Dudas',
            body: null,
            items: [{ question: '¿Pregunta?', answer: 'Respuesta.' }],
          },
        ].map((section) => ({ ...section, enabled: true })),
        version: brand.version,
      });
      await panel.publishBrand(brand, name);
      return { name, slug };
    }),
  );

  // Los colores llegan en el HTML inicial: no hay parpadeo aunque JavaScript tarde.
  const html = await (await request.get(`/marcas/${violet.slug}`)).text();
  expect(html).toMatch(/<sp-root[^>]*--sp-color-primary: #5b2a86/);
  expect(html).toContain('<meta name="theme-color" content="#5b2a86"');
  expect(html).toContain(`<title>${violet.name} | `);
  expect(html).toContain(`Portada ${violet.name}`);
  const filtered = await (await request.get(`/productos?marca=${orange.slug}`)).text();
  expect(filtered).toMatch(/<sp-root[^>]*--sp-color-primary: #b3470f/);

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const color = () =>
    page
      .locator('sp-root')
      .evaluate((root) => getComputedStyle(root).getPropertyValue('--sp-color-primary').trim());

  await page.goto(`/marcas/${violet.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Portada ${violet.name}`);
  await page.getByText('¿Pregunta?').click();
  await expect(page.getByText('Respuesta.')).toBeVisible();

  // En el navegador: con dos marcas, o al quitar el filtro, vuelven los colores de Salud Plena.
  await page.goto(`/productos?marca=${violet.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Productos de ${violet.name}`);
  expect(await color()).toBe('rgb(91, 42, 134)');
  await page.getByRole('link', { name: `Quitar filtro Marca: ${violet.name}` }).click();
  await expect.poll(color).toBe('rgb(0, 83, 166)');
  await page.goto(`/productos?marca=${violet.slug}&marca=${orange.slug}`);
  expect(await color()).toBe('rgb(0, 83, 166)');
  await page.goto(`/marcas/${orange.slug}`);
  await page.getByRole('link', { name: /^Volver a/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(color).toBe('rgb(0, 83, 166)');
  expect(errors).toEqual([]);
});

test('la navegación pública está completa y cabe en 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  for (const { link, path, heading } of [
    { link: 'Productos', path: /\/productos$/, heading: 'Productos' },
    { link: 'Cómo comprar', path: /\/como-comprar$/, heading: 'Cómo comprar' },
    { link: 'Contacto', path: /\/contacto$/, heading: 'Contacto' },
    { link: 'Marcas', path: /\/marcas/, heading: /.+/ },
    { link: 'Inicio', path: /\/$/, heading: /.+/ },
  ]) {
    await page.locator('header summary').click();
    const menu = page.getByRole('navigation', { name: 'Menú' });
    // En la página de una única marca, el menú es el suyo: se vuelve con el enlace de arriba.
    const entry = menu.getByRole('link', { name: link, exact: true });
    await ((await entry.count()) ? entry : page.getByRole('link', { name: /^Volver a/ })).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, link).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test('las páginas legales en borrador y las marcas inexistentes responden 404', async ({
  request,
}) => {
  for (const path of ['/legal/terminos', '/legal/no-existe', '/marcas/no-existe']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toContain('<meta name="robots" content="noindex, follow"');
  }
});
