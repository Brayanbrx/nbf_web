import { readFile } from 'node:fs/promises';
import { APIRequestContext, Page, TestInfo, expect, test } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, createBrand, fill, loginToPanel, openMenu, png, unique } from './support';

/** Gate de F4. Los precios son sintéticos: los de una marca real no van en las pruebas. */

const slugify = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

const structuredData = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map((match) =>
    JSON.parse(match[1]),
  );

async function ssr(request: APIRequestContext, path: string) {
  const response = await request.get(path, { maxRedirects: 0 });
  return { status: response.status(), headers: response.headers(), html: await response.text() };
}

async function confirm(page: Page, action: string): Promise<void> {
  await page.getByRole('button', { name: action, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
}

/** Marca publicada con tres productos, una categoría y un objetivo propios de esta prueba. */
async function seed(panel: PanelApi, info: TestInfo) {
  const id = unique('', info).slice(1);
  const brandName = `Firma ${id}`;
  const brand = await panel.send('POST', '/brands', {
    name: brandName,
    slug: `firma-${id}`,
    priceCurrency: 'BOB',
  });
  await panel.publishBrand(brand, brandName);
  const category = await panel.send('POST', '/categories', {
    name: `Colágenos ${id}`,
    slug: `colagenos-${id}`,
  });
  const goal = await panel.send('POST', '/wellness-goals', {
    name: `Descanso ${id}`,
    slug: `descanso-${id}`,
    icon: 'ENERGY',
  });
  const photo = await panel.image('PRODUCT', 700, 700, id);
  const base = { categoryId: category.id };
  const product = (name: string, basePrice: string, extra: object) =>
    panel.product(
      brand,
      { name: `${name} ${id}`, slug: slugify(`${name} ${id}`), basePrice, ...base, ...extra },
      photo,
    );
  await product('Ñandú Té', '1234.50', { goalIds: [goal.id] });
  await product('Maca', '80', { presentation: 'POWDER', availability: 'ON_REQUEST' });
  await product('Omega', '95.5', { availability: 'OUT_OF_STOCK' });
  return { id, brand, brandName, category, goal };
}

test.beforeEach(async ({ page }) => {
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
});

test('lo exportado a Excel se puede volver a revisar sin modificar el catálogo', async ({
  page,
}) => {
  await page.goto('/admin/productos');
  await expect(page.getByRole('heading', { name: 'Productos', level: 1 })).toBeVisible();
  const download = async (name: string, file: string) => {
    const pending = page.waitForEvent('download');
    await page.getByRole('link', { name }).click();
    const result = await pending;
    expect(result.suggestedFilename()).toBe(file);
    return result.path();
  };
  const exported = await download('Exportar catálogo completo', 'catalogo.xlsx');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Importar Excel' }).click();
  await download('Descargar plantilla', 'plantilla-productos.xlsx');
  await page
    .getByLabel('Archivo de productos')
    .setInputFiles({ name: 'catalogo.xlsx', mimeType: '', buffer: await readFile(exported) });
  await page.getByRole('button', { name: 'Ver vista previa' }).click();
  await expect(page.getByRole('heading', { name: 'Vista previa' })).toBeVisible();
  await expect(page.getByText('El catálogo sigue sin cambios.')).toBeVisible();
});

test('un producto creado en el panel se publica y llega a la tienda en el HTML del servidor', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  const panel = new PanelApi(page, browser);
  const brandName = unique('Marca Catálogo', info);
  const categoryName = unique('Proteínas', info);
  const brandSlug = await createBrand(page, brandName, 'Dólares (US$)', '9,80');
  await panel.send('POST', '/categories', { name: categoryName, slug: slugify(categoryName) });

  // Alta: el precio en bolivianos se ve antes de guardar.
  const name = unique('Colágeno Ñandú', info);
  await openMenu(page);
  await page.getByRole('link', { name: 'Productos', exact: true }).click();
  await page.getByRole('link', { name: 'Nuevo producto' }).click();
  await page.getByLabel('Marca').selectOption({ label: brandName });
  await fill(page.getByLabel('Nombre'), name);
  await fill(page.getByLabel('Código (SKU)'), unique('sku', info).slice(0, 40));
  const price = page.getByLabel(/Precio público en US\$/);
  await fill(price, '12,345');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByText('Escribe un precio mayor que 0')).toBeVisible();
  await fill(price, '12,35');
  await expect(page.getByText('En la tienda: Bs 121,03.')).toBeVisible();
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByTestId('price')).toHaveText('Bs 121,03');
  const slug = slugify(name);

  // Sin categoría ni foto no se publica.
  await confirm(page, 'Publicar');
  await expect(page.getByRole('alert')).toContainText('categoría');
  await expect(page.getByRole('alert')).toContainText('foto');
  expect((await ssr(request, `/productos/${slug}`)).status).toBe(404);

  await page.getByLabel('Categoría').selectOption({ label: categoryName });
  await fill(
    page.getByLabel('Descripción', { exact: false }).first(),
    'Texto del envase </script><img src=x onerror="document.title=1">',
  );
  const file = page.locator('input[type=file]');
  for (const [index, size] of [700, 720].entries()) {
    await file.setInputFiles({
      name: `foto-${size}.png`,
      mimeType: 'image/png',
      buffer: await png(browser, size, 700, name),
    });
    await expect(page.getByLabel(`Descripción de la foto ${index + 1}`)).toBeVisible({
      timeout: 30_000,
    });
  }
  await fill(page.getByLabel('Descripción de la foto 2'), 'Frasco de frente');
  await page.getByRole('button', { name: 'Subir foto 2' }).click();
  await expect(page.getByLabel('Descripción de la foto 1')).toHaveValue('Frasco de frente');
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await expect(page.getByText('Producto guardado.')).toBeVisible();
  await confirm(page, 'Publicar');
  await expect(page.getByTestId('product-status')).toHaveText('Publicado');

  // La marca sigue en borrador: el producto tampoco se ve, por ninguna vía.
  await expect(page.getByText(`falta publicar la marca ${brandName}`)).toBeVisible();
  expect((await ssr(request, `/productos/${slug}`)).status).toBe(404);
  expect((await request.get(`/api/v1/public/products/${slug}`)).status()).toBe(404);
  expect((await ssr(request, `/productos?buscar=${encodeURIComponent(name)}`)).html).not.toContain(
    `/productos/${slug}`,
  );

  const productUrl = page.url();
  const brands: { items?: unknown } = await (
    await page.request.get('/api/v1/admin/products/options')
  ).json();
  const brandId = (brands as { brands: { id: string; slug: string }[] }).brands.find(
    (brand) => brand.slug === brandSlug,
  )!.id;
  const draft = await (await page.request.get(`/api/v1/admin/brands/${brandId}`)).json();
  await panel.publishBrand({ id: brandId, slug: brandSlug, version: draft.version }, brandName);

  // HTML del servidor, sin ejecutar JavaScript.
  const { status, html } = await ssr(request, `/productos/${slug}`);
  expect(status).toBe(200);
  const origin = new URL(info.project.use.baseURL!).origin;
  expect(html).toContain(`<title>${name} | ${brandName} | Salud Plena Bolivia</title>`);
  expect(html).toContain(`<link rel="canonical" href="${origin}/productos/${slug}"`);
  expect(html).toMatch(/<meta property="og:image" content="https:\/\/[^"]+\/media\/[^"]+"/);
  expect(html).toContain('Bs 121,03');
  expect(html).toContain('alt="Frasco de frente"');
  // Ni el precio en dólares, ni el tipo de cambio, ni HTML escrito en la descripción.
  expect(html).not.toContain('12.35');
  expect(html).not.toContain('exchangeRate');
  expect(html).not.toContain('<img src=x');
  const [product, breadcrumb] = structuredData(html);
  expect(product).toMatchObject({
    '@type': 'Product',
    name,
    brand: { name: brandName },
    offers: {
      price: '121.03',
      priceCurrency: 'BOB',
      availability: 'https://schema.org/BackOrder',
    },
  });
  expect(product.aggregateRating).toBeUndefined();
  expect(breadcrumb['@type']).toBe('BreadcrumbList');

  // Cambiar el precio se refleja de inmediato.
  await page.goto(productUrl);
  await fill(page.getByLabel(/Precio público nuevo/), '10');
  await page.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(page.getByTestId('price')).toHaveText('Bs 98,00');
  expect((await ssr(request, `/productos/${slug}`)).html).toContain('Bs 98,00');

  // Y el tipo de cambio de la marca recalcula sus productos, que se revisan antes de aplicar.
  await page.goto(`/admin/marcas/${brandId}/tipo-de-cambio`);
  await fill(page.getByLabel(/Nuevo tipo de cambio/), '10');
  await page.getByRole('button', { name: 'Revisar cambio' }).click();
  const row = page.getByRole('dialog').getByRole('row', { name });
  await expect(row).toContainText('Bs 98,00');
  await expect(row).toContainText('Bs 100,00');
  await page.getByRole('dialog').getByRole('button', { name: 'Aplicar cambio' }).click();
  await expect(page.getByTestId('current-rate')).toHaveText('1 US$ = Bs 10,00');
  expect((await ssr(request, `/productos/${slug}`)).html).toContain('Bs 100,00');

  // Dirección nueva: la anterior redirige de forma permanente.
  await page.goto(productUrl);
  await fill(page.getByLabel('Dirección en la tienda'), `${slug}-nuevo`);
  await page.getByRole('button', { name: 'Guardar producto' }).click();
  await expect(page.getByText('Producto guardado.')).toBeVisible();
  const moved = await ssr(request, `/productos/${slug}`);
  expect(moved.status).toBe(301);
  expect(moved.headers['location']).toBe(`/productos/${slug}-nuevo`);

  // Archivado: desaparece de la tienda y se puede recuperar.
  await confirm(page, 'Archivar');
  await expect(page.getByTestId('product-status')).toHaveText('Archivado');
  for (const path of [`/productos/${slug}`, `/productos/${slug}-nuevo`]) {
    expect((await ssr(request, path)).status, path).toBe(404);
  }
  await expect(page.getByRole('button', { name: 'Recuperar' })).toBeVisible();
});

test('los filtros se comparten en la dirección y se combinan', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  const { id, brand, brandName, category, goal } = await seed(new PanelApi(page, browser), info);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  const apiCalls: string[] = [];
  page.on('request', (sent) => {
    if (sent.url().includes('/api/v1/public/')) {
      apiCalls.push(sent.url());
    }
  });

  // El enlace compartido llega filtrado desde el servidor y el navegador no repite las consultas.
  const url = `/productos?marca=${brand.slug}&disponibilidad=disponible&disponibilidad=a-pedido`;
  const shared = await ssr(request, url);
  expect(shared.status).toBe(200);
  expect(shared.html).toContain(`Maca ${id}`);
  expect(shared.html).not.toContain(`Omega ${id}`);
  expect(shared.html).toContain('<meta name="robots" content="noindex, follow"');
  expect(shared.html).not.toContain('rel="canonical"');
  await page.goto(url);
  const results = page.getByRole('region', { name: 'Resultados' });
  const names = results.getByRole('heading', { level: 3 });
  await expect(results.getByRole('status')).toHaveText(/^\s*2\s+productos\s*$/);
  await page.waitForLoadState('networkidle');
  expect(apiCalls).toEqual([]);

  // Quitar un filtro, ordenar y volver atrás.
  await page.getByRole('link', { name: 'Quitar filtro Disponible' }).click();
  await expect(names).toHaveText([`Maca ${id}`]);
  await page.getByRole('link', { name: 'Quitar filtro A pedido' }).click();
  await expect(names).toHaveCount(3);
  await page.getByLabel('Ordenar por').selectOption({ label: 'Menor precio' });
  await expect(names).toHaveText([`Maca ${id}`, `Omega ${id}`, `Ñandú Té ${id}`]);
  await expect(results.getByText('Bs 1.234,50')).toBeVisible();
  await expect(results.getByText('Agotado')).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Ordenar por')).toHaveValue('');

  // Formulario: varios tipos de filtro a la vez.
  const filters = page.getByRole('form', { name: 'Filtros' });
  const open = async () => {
    const toggle = filters.locator('summary');
    if ((await toggle.isVisible()) && !(await filters.getByLabel('Desde').isVisible())) {
      await toggle.click();
    }
  };
  await open();
  await filters.getByLabel('Polvo').check();
  await filters.getByLabel(`Colágenos ${id}`).check();
  await fill(filters.getByLabel('Hasta'), '90,50');
  await filters.getByRole('button', { name: 'Ver resultados' }).click();
  await expect(names).toHaveText([`Maca ${id}`]);
  expect(new URL(page.url()).searchParams.toString()).toBe(
    `marca=${brand.slug}&categoria=${category.slug}&presentacion=polvo&precio-max=90.50`,
  );

  // Búsqueda sin tildes ni mayúsculas. Empieza de nuevo, pero dentro de la marca abierta.
  await page.goto(`/productos?marca=${brand.slug}&precio-max=1&buscar=${id}`);
  await expect(results.getByText('No encontramos productos con esos filtros')).toBeVisible();
  await fill(page.getByRole('searchbox', { name: 'Buscar productos' }), `NANDU te ${id}`);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(names).toHaveText([`Ñandú Té ${id}`]);
  expect(new URL(page.url()).searchParams.get('marca')).toBe(brand.slug);

  // Ficha, con su marca, objetivo y relacionados.
  await names.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Ñandú Té ${id}`);
  await expect(page.getByRole('link', { name: brandName, exact: true })).toHaveAttribute(
    'href',
    `/productos?marca=${brand.slug}`,
  );
  await expect(page.getByRole('link', { name: `Descanso ${id}` })).toHaveAttribute(
    'href',
    `/productos?objetivo=${goal.slug}`,
  );
  const related = page.getByRole('region', { name: 'Productos relacionados' });
  await related.getByRole('link', { name: `Omega ${id}` }).click();
  await expect(page.getByText('Por ahora no se puede pedir.')).toBeVisible();
  await expect(page).toHaveTitle(`Omega ${id} | ${brandName} | Salud Plena Bolivia`);
  await expect(page.locator('head link[rel=canonical]')).toHaveCount(1);
  expect(errors).toEqual([]);

  // Despublicar la marca oculta todo de una vez.
  const admin = await (await page.request.get(`/api/v1/admin/brands/${brand.id}`)).json();
  await new PanelApi(page, browser).send('POST', `/brands/${brand.id}/unpublish`, {
    version: admin.version,
  });
  expect((await ssr(request, `/productos/omega-${id}`)).status).toBe(404);
  const after = await ssr(request, `/productos?buscar=${id}`);
  expect(after.html).not.toContain(`/productos/omega-${id}`);
  expect(after.html).not.toContain(`firma-${id}`);
});

test('sin JavaScript se busca, se filtra y se abre una ficha', async ({ page, browser }, info) => {
  test.slow();
  const { id, brandName } = await seed(new PanelApi(page, browser), info);
  const { baseURL, ignoreHTTPSErrors, viewport, userAgent } = info.project.use;
  const context = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors,
    viewport,
    userAgent,
    javaScriptEnabled: false,
  });
  const visitor = await context.newPage();
  await visitor.goto('/productos');
  const summary = visitor.locator('.sp-filters summary');
  if (await summary.isVisible()) {
    await summary.click();
  }
  await visitor.getByLabel(brandName).check();
  await visitor.getByRole('button', { name: 'Ver resultados' }).click();
  await expect(visitor).toHaveURL(/marca=firma-/);
  await expect(visitor.getByRole('heading', { level: 3 })).toHaveCount(3);
  await visitor.getByRole('link', { name: `Maca ${id}` }).click();
  await expect(visitor.getByTestId('price')).toHaveText('Bs 80,00');
  await context.close();
});

test('los destacados de una marca se eligen y se ordenan', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  const { id, brand } = await seed(new PanelApi(page, browser), info);
  await page.goto(`/admin/marcas/${brand.id}/destacados`);
  await page.getByRole('button', { name: `Añadir Maca ${id}` }).click();
  await page.getByRole('button', { name: `Añadir Omega ${id}` }).click();
  await page.getByRole('button', { name: `Subir Omega ${id}` }).click();
  await page.getByRole('button', { name: 'Guardar destacados' }).click();
  await expect(page.getByText('Destacados guardados.')).toBeVisible();
  const featured: { name: string }[] = await (
    await request.get(`/api/v1/public/brands/${brand.slug}/featured-products`)
  ).json();
  expect(featured.map((product) => product.name)).toEqual([`Omega ${id}`, `Maca ${id}`]);
});

test('una dirección rara no rompe el catálogo', async ({ request }) => {
  const odd = await ssr(
    request,
    '/productos?presentacion=x&orden=DROP&pagina=999999999&precio-min=1e999&marca=%3Cscript%3E&buscar=%25%27%3B',
  );
  expect(odd.status).toBe(200);
  for (const path of ['/productos/no-existe', '/productos/%00']) {
    expect([400, 404], path).toContain((await ssr(request, path)).status);
  }
});
