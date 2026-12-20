import { Page, expect, test } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, fill, loginToPanel, png, unique } from './support';

/** Gate de F12: un combo de dos marcas se arma, se vende y se entrega; editarlo no cambia lo vendido. */

async function add(panel: Page, product: string, quantity: string): Promise<void> {
  await fill(panel.getByLabel('Añadir productos'), product);
  // Está dentro del formulario del combo: Intro busca y no guarda.
  await panel.getByLabel('Añadir productos').press('Enter');
  await panel.getByRole('button', { name: `Añadir ${product}` }).click();
  await fill(panel.getByLabel(`Cantidad de ${product}`), quantity);
}

async function save(panel: Page): Promise<void> {
  await panel.getByRole('button', { name: 'Guardar combo' }).click();
  await expect(panel.getByText('Combo guardado.')).toBeVisible();
}

async function addToCart(page: Page, path: string): Promise<void> {
  await page.goto(path);
  // Antes de la hidratación el botón aún no responde.
  await expect(async () => {
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await expect(page.getByRole('link', { name: 'Ver carrito' })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

test('un combo de dos marcas se vende y conserva lo que llevaba aunque después se edite', async ({
  page,
  browser,
  request,
}, info) => {
  test.slow();
  const panel = await (await browser.newContext()).newPage();
  await loginToPanel(panel, 'admin', adminPassword());
  await expect(panel.getByRole('heading', { level: 1 })).toContainText('Hola,');
  const id = unique('', info).slice(1);
  const [first, second] = await new PanelApi(panel, browser).twoBrands(id);
  const name = `Combo ${id}`;
  const slug = `combo-${id}`.toLowerCase();

  // Se arma en el panel con productos de las dos marcas y un precio menor que la suma.
  await panel.goto('/admin/combos/nuevo');
  await fill(panel.getByLabel('Nombre'), name);
  await fill(panel.getByLabel('Código (SKU)'), slug.slice(-40).replace(/^-/, ''));
  await expect(panel.getByLabel('Dirección en la tienda')).toHaveValue(slug);
  await panel.getByRole('button', { name: 'Crear combo' }).click();
  await expect(panel.getByRole('heading', { level: 1, name })).toBeVisible();
  await add(panel, first.name, '2');
  await add(panel, second.name, '1');
  await expect(panel.getByTestId('separate')).toHaveText(/Bs\s390,50/);
  await panel.locator('input[type=file]').setInputFiles({
    name: 'combo.png',
    mimeType: 'image/png',
    buffer: await png(browser, 700, 700, name),
  });
  await expect(panel.getByLabel('Descripción de la foto 1')).toBeVisible({ timeout: 30_000 });
  await save(panel);
  await panel.getByLabel('Un precio fijo en bolivianos').check();
  await fill(panel.getByLabel('Precio del combo en Bs'), '350,40');
  await panel.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(panel.getByTestId('price')).toHaveText(/Bs\s350,40/);
  expect((await request.get(`/combos/${slug}`)).status()).toBe(404);
  await panel.getByRole('button', { name: 'Publicar', exact: true }).click();
  await panel.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
  await expect(panel.getByTestId('bundle-status')).toHaveText('Publicado');

  // Llega en el HTML del servidor y se compra junto con un producto suelto.
  const html = await (await request.get(`/combos/${slug}`)).text();
  expect(html).toContain(name);
  expect(html).toContain(first.brandName);
  expect(html).toContain(second.brandName);
  await addToCart(page, `/combos/${slug}`);
  await expect(page.getByText(/Ahorras Bs\s40,10/)).toBeVisible();
  await addToCart(page, `/productos/${first.slug}`);
  await page.getByRole('link', { name: 'Ver carrito' }).click();
  await expect(page.getByTestId('subtotal')).toHaveText(/Bs\s500,40/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Continuar' }).click();
  await fill(page.getByLabel('Ciudad'), 'La Paz');
  await page.getByRole('button', { name: 'Enviar pedido como invitado' }).click();
  const heading = page.getByRole('heading', { level: 1, name: /^Pedido SP-/ });
  await expect(heading).toBeVisible();
  const reference = (await heading.innerText()).replace('Pedido ', '');
  const chat = await page.getByRole('link', { name: 'Enviar por WhatsApp' }).getAttribute('href');
  expect(new URL(chat!).searchParams.get('text')).toContain(
    `Lleva 2 × ${first.name}, 1 × ${second.name}`,
  );

  // El combo pasa a ser otro. El pedido no se entera.
  await panel.getByRole('button', { name: `Quitar ${second.name}` }).click();
  await save(panel);
  await panel.goto(`/admin/pedidos?q=${reference}`);
  await panel.getByRole('link', { name: reference }).click();
  await expect(panel.getByText('El combo cambió después del pedido.')).toBeVisible();
  await expect(panel.getByText(`1 × ${second.name}`)).toBeVisible();
  await panel.getByRole('button', { name: 'Preparar cotización' }).click();
  await fill(panel.getByLabel('Costo del envío en Bs'), '10');
  await panel.getByRole('button', { name: 'Enviar cotización' }).click();
  await expect(panel.getByText('Cotización enviada.')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Aceptar el total' }).click();
  await expect(page.getByTestId('qr')).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText(/Bs\s510,40/);
  await expect(page.getByText(`1 × ${second.name} (${second.brandName})`)).toBeVisible();

  // Si uno de sus productos deja de verse, el combo desaparece de la tienda.
  await panel.goto(`/admin/productos/${first.id}`);
  await panel.getByRole('button', { name: 'Retirar de la tienda' }).click();
  await panel.getByRole('dialog').getByRole('button', { name: 'Retirar de la tienda' }).click();
  await expect(panel.getByText('Producto retirado de la tienda.')).toBeVisible();
  expect((await request.get(`/combos/${slug}`)).status()).toBe(404);
  await panel.context().close();
});
