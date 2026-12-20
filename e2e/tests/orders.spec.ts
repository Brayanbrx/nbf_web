import { Browser, Page, TestInfo, expect, test } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, fill, linkFromEmail, loginToPanel, unique } from './support';

/** Gate de F6: carrito, pedido sin cuenta o con ella y consulta privada. Precios sintéticos. */

const PASSWORD = 'mi primera frase larga';
const ORDERS = '**/api/v1/public/orders';

/** Dos productos de dos marcas, publicados con una sesión aparte: quien compra no tiene sesión. */
async function seed(browser: Browser, info: TestInfo) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
  const panel = new PanelApi(page, browser);
  const id = unique('', info).slice(1);
  const products = await panel.twoBrands(id);
  await context.close();
  return products;
}

async function addToCart(page: Page, slug: string): Promise<void> {
  await page.goto(`/productos/${slug}`);
  // Antes de la hidratación el botón aún no responde.
  await expect(async () => {
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await expect(page.getByRole('link', { name: 'Ver carrito' })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

const cartOf = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('sp-cart') ?? '{"items":[]}').items);

const orderHeading = (page: Page) =>
  page.getByRole('heading', { level: 1, name: /^Pedido SP-[2-9A-Z]{5}$/ });

async function referenceOf(page: Page): Promise<string> {
  await expect(orderHeading(page)).toBeVisible();
  return (await orderHeading(page).innerText()).replace('Pedido ', '');
}

const whatsappText = async (page: Page, name: string) =>
  new URL((await page.getByRole('link', { name }).getAttribute('href'))!).searchParams.get('text')!;

async function register(page: Page, email: string): Promise<void> {
  await page.goto('/registro');
  await fill(page.getByLabel('Nombre'), 'Cliente de Prueba');
  await fill(page.getByLabel('Correo'), email);
  await fill(page.getByLabel('Contraseña', { exact: true }), PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
}

async function verify(page: Page, email: string): Promise<void> {
  await page.goto(await linkFromEmail(page.request, email, 'Confirma tu correo'));
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
}

async function login(page: Page, email: string, password = PASSWORD): Promise<void> {
  await fill(page.getByLabel('Correo'), email);
  await fill(page.getByLabel('Contraseña', { exact: true }), password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

test('un invitado compra productos de dos marcas sin dar su correo', async ({
  page,
  browser,
  context,
}, info) => {
  test.slow();
  const [first, second] = await seed(browser, info);
  await addToCart(page, first.slug);
  await addToCart(page, second.slug);

  await page.getByRole('link', { name: 'Ver carrito' }).click();
  const group = page.getByRole('group', { name: `Cantidad de ${first.name}` });
  await group.getByRole('button', { name: 'Agregar uno' }).click();
  await expect(page.getByText(/Bs\s390,50/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Bs\s390,50/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('link', { name: 'Continuar' }).click();
  await fill(page.getByLabel('Ciudad'), 'La Paz');
  let sent = 0;
  page.on('request', (request) => {
    sent += Number(request.method() === 'POST' && request.url().endsWith('/public/orders'));
  });
  await page.getByRole('button', { name: 'Enviar pedido como invitado' }).dblclick();
  const reference = await referenceOf(page);
  expect(sent).toBe(1);
  expect(await cartOf(page)).toEqual([]);

  const text = await whatsappText(page, 'Enviar por WhatsApp');
  expect(text).toContain(`Ref: ${reference}`);
  expect(text).toContain(`• 2 × ${first.name}`);
  const token = new URL(page.url()).hash.slice(1);
  expect(token.length).toBeGreaterThan(40);
  expect(text).not.toContain(token);

  // El enlace abre el pedido en otro navegador; la referencia sola, no.
  const other = await (await browser.newContext()).newPage();
  await other.goto(`/pedido#${token}`);
  await expect(other.getByRole('heading', { name: `Pedido ${reference}` })).toBeVisible();
  await expect(other.getByText('Por confirmar.')).toBeVisible();
  await other.goto('/');
  await other.goto(`/pedido#${reference}`);
  await expect(
    other.getByRole('heading', { name: 'Este enlace no abre ningún pedido' }),
  ).toBeVisible();
  await other.context().close();
  expect(await context.cookies()).not.toContainEqual(expect.objectContaining({ value: token }));
});

test('si la respuesta se pierde, reintentar no duplica el pedido', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const [product] = await seed(browser, info);
  await addToCart(page, product.slug);
  await page.goto('/checkout');
  await fill(page.getByLabel('Ciudad'), 'Oruro');

  // El servidor registra el pedido, pero la respuesta nunca llega al navegador.
  let lost = '';
  await page.route(ORDERS, async (route) => {
    lost = (await (await route.fetch()).json()).reference;
    await route.abort();
  });
  await page.getByRole('button', { name: 'Enviar pedido como invitado' }).click();
  await expect(page.getByRole('alert')).toContainText('No pudimos registrar tu pedido');
  expect(lost).toMatch(/^SP-/);
  expect(await cartOf(page)).toHaveLength(1);
  expect(await whatsappText(page, 'Consultar por WhatsApp')).not.toMatch(/Ref|SP-/);

  await page.unroute(ORDERS);
  await page.getByRole('button', { name: 'Reintentar' }).click();
  expect(await referenceOf(page)).toBe(lost);
});

test('una cuenta sin confirmar o una contraseña equivocada no impiden comprar', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const [product] = await seed(browser, info);
  const email = `${unique('sin-confirmar', info)}@saludplena.test`;
  await register(page, email);
  await addToCart(page, product.slug);
  await page.goto('/checkout');
  await page.getByRole('link', { name: 'inicia sesión' }).click();
  await login(page, email, 'otra frase cualquiera');
  await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos.');
  await login(page, email);
  await expect(page.getByRole('alert')).toContainText('Confirma tu correo');

  await page.goto('/checkout');
  await fill(page.getByLabel('Ciudad'), 'Tarija');
  await page.getByRole('button', { name: 'Enviar pedido como invitado' }).click();
  await referenceOf(page);
});

test('cada cliente ve solo sus pedidos y conserva su carrito al entrar', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const [product] = await seed(browser, info);
  const email = `${unique('compra', info)}@saludplena.test`;
  await register(page, email);
  await verify(page, email);
  await addToCart(page, product.slug);
  await page.goto('/checkout');
  await page.getByRole('link', { name: 'inicia sesión' }).click();
  await login(page, email);
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('radio', { name: /Con mi cuenta/ })).toBeChecked();
  expect(await cartOf(page)).toHaveLength(1);
  await fill(page.getByLabel('Ciudad'), 'Sucre');
  await page.getByRole('button', { name: 'Enviar pedido', exact: true }).click();
  const reference = await referenceOf(page);

  // Con la misma sesión, pero como invitado: no queda en la cuenta.
  await page.goto(`/productos/${product.slug}`);
  await page.goto(`/checkout?producto=${product.slug}&cantidad=1`);
  await page.getByRole('radio', { name: 'Como invitado' }).check();
  await fill(page.getByLabel('Ciudad'), 'Sucre');
  await page.getByRole('button', { name: 'Enviar pedido como invitado' }).click();
  expect(await referenceOf(page)).not.toBe(reference);

  await page.goto('/mi-cuenta/pedidos');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: reference }).click();
  await expect(page.getByRole('heading', { name: `Pedido ${reference}` })).toBeVisible();
  const own = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect.poll(() => cartOf(page)).toHaveLength(1);

  // Otra persona, con su propia cuenta, no puede abrirlo.
  const other = await (await browser.newContext()).newPage();
  const otherEmail = `${unique('ajeno', info)}@saludplena.test`;
  await register(other, otherEmail);
  await verify(other, otherEmail);
  await other.goto('/iniciar-sesion');
  await login(other, otherEmail);
  await expect(other.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await other.goto(own);
  await expect(
    other.getByRole('heading', { name: 'Este pedido no está en tu cuenta' }),
  ).toBeVisible();
  const api = `/api/v1/customer/orders/${own.split('/').pop()}`;
  expect((await other.request.get(api)).status()).toBe(404);
  await other.context().close();

  // Sin sesión tampoco.
  await page.context().clearCookies();
  expect((await page.request.get(api)).status()).toBe(401);
});

test('el panel desactiva y reactiva al cliente sin perder sus pedidos', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const [product] = await seed(browser, info);
  const email = `${unique('cuenta', info)}@saludplena.test`;
  await register(page, email);
  await verify(page, email);
  await page.goto('/iniciar-sesion');
  await login(page, email);
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await page.goto(`/checkout?producto=${product.slug}&cantidad=1`);
  await fill(page.getByLabel('Ciudad'), 'Sucre');
  await page.getByRole('button', { name: 'Enviar pedido', exact: true }).click();
  const reference = await referenceOf(page);

  const panel = await (await browser.newContext()).newPage();
  if (info.project.name === 'mobile') await panel.setViewportSize({ width: 390, height: 844 });
  await loginToPanel(panel, 'admin', adminPassword());
  await expect(panel.getByRole('heading', { level: 1 })).toContainText('Hola,');
  await panel.goto('/admin/clientes');
  await fill(panel.getByLabel('Buscar por nombre o correo'), email);
  const search = panel.waitForResponse('**/api/v1/admin/customers/search?*');
  await panel.getByRole('button', { name: 'Buscar', exact: true }).click();
  expect((await search).status()).toBe(200);
  await expect(panel.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await panel.getByRole('link', { name: 'Cliente de Prueba' }).click();
  await expect(panel.getByText(email, { exact: true })).toBeVisible();
  await expect(panel.getByRole('link', { name: reference })).toBeVisible();
  expect(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const action of ['Desactivar', 'Reactivar']) {
    await panel.getByRole('button', { name: action + ' cuenta' }).click();
    await panel.getByRole('dialog').getByRole('button', { name: action }).click();
    await expect(
      panel.getByRole('heading', {
        name: action === 'Desactivar' ? 'Cuenta desactivada' : 'Cuenta activa',
      }),
    ).toBeVisible();
    expect((await page.request.get('/api/v1/customer/me')).status()).toBe(401);
  }
  await panel.getByRole('link', { name: reference }).click();
  await expect(panel.getByRole('heading', { name: reference, level: 1 })).toBeVisible();
  await panel.context().close();
  await page.goto('/iniciar-sesion');
  await login(page, email);
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  await page.goto('/mi-cuenta/pedidos');
  await expect(page.getByRole('link', { name: reference })).toBeVisible();
});

test('las páginas de un pedido no se guardan en caché, no se indexan ni envían su dirección', async ({
  request,
}) => {
  for (const path of ['/checkout', '/pedido', '/mi-cuenta/pedidos']) {
    const headers = (await request.get(path)).headers();
    expect(headers['cache-control'], path).toContain('no-store');
    expect(headers['referrer-policy'], path).toBe('no-referrer');
    expect(headers['x-robots-tag'], path).toContain('noindex');
  }
  const response = await request.get('/api/v1/public/orders/private', {
    headers: { Authorization: 'Bearer no-existe' },
  });
  expect(response.status()).toBe(404);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await (await request.get('/carrito')).text()).toContain('noindex');
});
