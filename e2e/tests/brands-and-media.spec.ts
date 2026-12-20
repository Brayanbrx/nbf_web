import { expect, test } from '@playwright/test';
import {
  adminPassword,
  createBrand,
  fill,
  loginToPanel,
  png,
  postAsPanel,
  unique,
  upload,
} from './support';

test.beforeEach(async ({ page }) => {
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
});

/** Gate de F3. */
test('dos marcas: una completa y publicada, la otra en borrador e invisible', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  const name = unique('Marca Uno', info);
  const slug = await createBrand(page, name, 'Dólares (US$)', '9,80');
  expect(slug).toMatch(/^marca-uno-[a-z0-9-]+$/);

  // Sin descripción ni logo no se publica.
  await page.getByRole('button', { name: 'Publicar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('alert')).toContainText('Escribe la descripción.');
  await expect(page.getByRole('alert')).toContainText('Sube el logo.');
  expect((await request.get(`/api/v1/public/brands/${slug}`)).status()).toBe(404);

  await fill(page.getByLabel('Descripción'), 'Texto de prueba de la marca.');
  await upload(page, 'Logo', await png(browser, 480, 160, name));
  await page.getByRole('button', { name: 'Guardar datos' }).click();
  await expect(page.getByText('Datos guardados.')).toBeVisible();

  // Aspecto: avisa de un texto ilegible y deja corregirlo.
  const tabs = page.getByRole('navigation', { name: 'Ficha de la marca' });
  await tabs.getByRole('link', { name: 'Aspecto' }).click();
  const text = page.getByLabel('Color del texto', { exact: true });
  await fill(text, '#cccccc');
  await expect(page.getByText('El texto no se lee bien sobre el fondo')).toBeVisible();
  await fill(text, '#222222');
  await fill(page.getByLabel('Color principal', { exact: true }), '#7a1f5c');
  await expect(page.getByText('Los colores se leen bien.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar aspecto' }).click();
  await expect(page.getByText('Aspecto guardado.')).toBeVisible();

  // Secciones: la imagen exige descripción alternativa.
  await tabs.getByRole('link', { name: 'Secciones' }).click();
  await page.getByRole('button', { name: 'Portada' }).click();
  const hero = page.getByRole('region', { name: 'Portada' });
  await fill(hero.getByLabel('Título'), 'Bienvenida de prueba');
  await upload(page, 'Banner para computadora', await png(browser, 1920, 960, name));
  await upload(page, 'Banner para celular', await png(browser, 1080, 1350, name));
  await page.getByRole('button', { name: 'Guardar secciones' }).click();
  await expect(hero.getByLabel('Descripción de la imagen')).toHaveAttribute('aria-invalid', 'true');
  await fill(hero.getByLabel('Descripción de la imagen'), 'Fondo de color');
  await page.getByRole('button', { name: 'Guardar secciones' }).click();
  await expect(page.getByText('Secciones guardadas.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Vista previa' })).toContainText(
    'Bienvenida de prueba',
  );

  await page.getByRole('button', { name: 'Publicar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByTestId('brand-status')).toHaveText('Publicada');

  // La tienda recibe el tema, el contenido y todas las variantes.
  const brand = await (await request.get(`/api/v1/public/brands/${slug}`)).json();
  expect(brand.theme).toMatchObject({ primaryColor: '#7a1f5c', textColor: '#222222' });
  expect(JSON.stringify(brand)).not.toContain('exchangeRate');
  const desktop: { type: string; width: number; url: string }[] =
    brand.sections[0].desktopImage.sources;
  expect(desktop.map((source) => `${source.type} ${source.width}`).sort()).toEqual([
    'image/avif 1440',
    'image/avif 1920',
    'image/avif 960',
    'image/webp 1440',
    'image/webp 1920',
    'image/webp 960',
  ]);
  for (const source of [...desktop, ...brand.logo.sources]) {
    const image = await request.get(source.url);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe(source.type);
    expect(image.headers()['cache-control']).toContain('immutable');
  }
  // El original no es público.
  const folder = desktop[0].url.slice(0, desktop[0].url.lastIndexOf('/'));
  for (const path of [
    `${folder}/original.png`,
    `${folder.replace('/media/', '/media/private/')}/original.png`,
    `${folder.replace('/media/', '/media/%2e%2e/private/')}/original.png`,
  ]) {
    const response = await request.get(path);
    expect(response.headers()['content-type'] ?? '', path).not.toContain('image/');
  }

  // La segunda marca sigue en borrador y no usa tipo de cambio.
  const second = await createBrand(page, unique('Marca Dos', info), 'Bolivianos (Bs)');
  await expect(tabs.getByRole('link', { name: 'Datos' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Tipo de cambio' })).toHaveCount(0);
  const published: { slug: string }[] = await (await request.get('/api/v1/public/brands')).json();
  expect(published.map((b) => b.slug)).toContain(slug);
  expect(published.map((b) => b.slug)).not.toContain(second);
});

test('el tipo de cambio se revisa, se confirma y queda en el historial', async ({ page }, info) => {
  await createBrand(page, unique('Marca Cambio', info), 'Dólares (US$)', '9,80');
  await page.getByRole('link', { name: 'Tipo de cambio' }).click();
  await expect(page.getByTestId('current-rate')).toHaveText('1 US$ = Bs 9,80');

  const rate = page.getByLabel(/Nuevo tipo de cambio/);
  await fill(rate, '0');
  await page.getByRole('button', { name: 'Revisar cambio' }).click();
  await expect(page.getByText('Escribe un número mayor que 0')).toBeVisible();

  // Un dedazo de 9,80 a 98 exige una confirmación adicional.
  await fill(rate, '98');
  await page.getByRole('button', { name: 'Revisar cambio' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('900,00 %');
  await expect(dialog.getByRole('button', { name: 'Aplicar cambio' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();

  await fill(rate, '9,95');
  await fill(page.getByLabel('Motivo'), 'Prueba');
  await page.getByRole('button', { name: 'Revisar cambio' }).click();
  await dialog.getByRole('button', { name: 'Aplicar cambio' }).click();
  await expect(page.getByTestId('current-rate')).toHaveText('1 US$ = Bs 9,95');
  await expect(page.getByRole('cell', { name: '9,80 → 9,95' })).toBeVisible();
});

test('las categorías se crean, se anidan y se ordenan', async ({ page, request }, info) => {
  const root = unique('Suplementos', info);
  const names = [unique('Vitaminas', info), unique('Colágeno', info)];
  await page.goto('/admin/categorias');
  const dialog = page.getByRole('dialog');
  for (const [name, parent] of [
    [root, 'Ninguna: es principal'],
    [names[0], root],
    [names[1], root],
  ]) {
    await page.getByRole('button', { name: 'Nueva categoría' }).click();
    await fill(dialog.getByLabel('Nombre'), name);
    await dialog.getByLabel('Dentro de').selectOption({ label: parent });
    await dialog.getByRole('button', { name: 'Guardar categoría' }).click();
    await expect(page.getByRole('button', { name: `Editar ${name}` })).toBeVisible();
  }

  const up = page.getByRole('button', { name: `Subir ${names[1]}` });
  await up.focus();
  await page.keyboard.press('Enter');
  await expect(up).toHaveAttribute('aria-disabled', 'true');
  await expect(up).toBeFocused();

  type Node = { name: string; children: Node[] };
  const tree: Node[] = await (await request.get('/api/v1/public/categories')).json();
  const children = tree.find((node) => node.name === root)?.children.map((node) => node.name);
  expect(children).toEqual([names[1], names[0]]);

  // Una categoría no puede ir dentro de sí misma ni desactivarse con subcategorías activas.
  await page.getByRole('button', { name: `Editar ${root}` }).click();
  await expect(dialog.getByLabel('Dentro de').getByRole('option', { name: names[0] })).toHaveCount(
    0,
  );
  await dialog.getByRole('checkbox', { name: /^Activa/ }).uncheck();
  await dialog.getByRole('button', { name: 'Guardar categoría' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Tiene subcategorías activas');
});

test('los objetivos de bienestar se crean y se desactivan', async ({ page, request }, info) => {
  const name = unique('Energía', info);
  await page.goto('/admin/objetivos');
  await page.getByRole('button', { name: 'Nuevo objetivo' }).click();
  const dialog = page.getByRole('dialog');
  await fill(dialog.getByLabel('Nombre'), name);
  await dialog.getByLabel('Ícono').selectOption({ label: 'Energía' });
  await dialog.getByRole('button', { name: 'Guardar objetivo' }).click();
  await expect(page.getByText('Objetivo creado.')).toBeVisible();
  const goals = async () =>
    ((await (await request.get('/api/v1/public/wellness-goals')).json()) as { name: string }[]).map(
      (goal) => goal.name,
    );
  expect(await goals()).toContain(name);

  await page.getByRole('button', { name: `Editar ${name}` }).click();
  await dialog.getByRole('checkbox', { name: /^Activo/ }).uncheck();
  await dialog.getByRole('button', { name: 'Guardar objetivo' }).click();
  await expect(page.getByText('Objetivo guardado.')).toBeVisible();
  expect(await goals()).not.toContain(name);
});

test('las imágenes no válidas se rechazan y los QR no se publican', async ({
  page,
  browser,
}, info) => {
  await page.goto('/admin/imagenes');
  const input = page.locator('input[type=file]');
  const error = page.getByRole('alert');
  await input.setInputFiles({
    name: 'falsa.png',
    mimeType: 'image/png',
    buffer: Buffer.from('<svg onload="alert(1)"/>'),
  });
  await expect(error).toContainText('Sube una imagen JPG, PNG o WebP.');

  const image = await png(browser, 400, 200, unique('logo', info));
  await input.setInputFiles({
    name: 'cortada.png',
    mimeType: 'image/png',
    buffer: image.subarray(0, image.length / 2),
  });
  await expect(error).toContainText('La imagen está dañada o incompleta.');

  // Subir y eliminar una imagen que nadie usa.
  const name = `${unique('logo', info)}.png`;
  await input.setInputFiles({ name, mimeType: 'image/png', buffer: image });
  await expect(page.getByText(`Imagen lista: ${name}.`)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: `Eliminar ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Imagen eliminada.')).toBeVisible();

  // El límite también lo aplica el servidor, no solo el formulario.
  const tooBig = await postAsPanel(page, '/api/v1/admin/media', {
    purpose: 'PRODUCT',
    file: { name: 'grande.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(15.5 * 1024 * 1024) },
  });
  expect(tooBig.status()).toBe(413);

  const qr = await postAsPanel(page, '/api/v1/admin/media', {
    purpose: 'QR',
    file: {
      name: 'qr.png',
      mimeType: 'image/png',
      buffer: await png(browser, 500, 500, unique('qr', info)),
    },
  });
  expect(qr.status()).toBe(201);
  expect((await qr.json()).image).toBeNull();
});
