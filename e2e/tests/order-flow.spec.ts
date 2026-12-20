import { Browser, Page, TestInfo, expect, test } from '@playwright/test';
import { PanelApi } from './panel-api';
import { adminPassword, csrfHeader, fill, linkFromEmail, loginToPanel, unique } from './support';

/** Gate de F7: del producto a la entrega, con cotización, QR y pago. Dinero y QR de mentira. */

const PRIVATE = '/api/v1/public/orders/private';
const PASSWORD = 'mi primera frase larga';

/** El vendedor, en su propio navegador, y un producto publicado. */
async function seller(browser: Browser, info: TestInfo) {
  const page = await (await browser.newContext()).newPage();
  await loginToPanel(page, 'admin', adminPassword());
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola,');
  const panel = new PanelApi(page, browser);
  const id = unique('', info).slice(1);
  const name = `Casa ${id}`;
  const brand = await panel.send('POST', '/brands', {
    name,
    slug: `casa-${id}`,
    priceCurrency: 'BOB',
  });
  await panel.publishBrand(brand, name);
  const photo = await panel.image('PRODUCT', 700, 700, id);
  const product = { name: `Artículo ${id}`, slug: `articulo-${id}` };
  const category = await panel.send('POST', '/categories', {
    name: `Entrega ${id}`,
    slug: `entrega-${id}`,
  });
  await panel.product(brand, { ...product, categoryId: category.id, basePrice: '1150.10' }, photo);
  return { page, panel, product };
}

async function order(page: Page, slug: string, quantity: number, button: string): Promise<string> {
  await page.goto(`/productos/${slug}`);
  const count = page.getByLabel('Cantidad', { exact: true });
  if (quantity > 1) {
    await fill(count, String(quantity));
    await count.blur();
  }
  await page.getByRole('button', { name: 'Comprar ahora' }).click();
  await expect(page).toHaveURL(new RegExp(`/checkout\\?producto=${slug}&cantidad=${quantity}$`));
  await fill(page.getByLabel('Ciudad'), 'La Paz');
  await page.getByRole('button', { name: button, exact: true }).click();
  const heading = page.getByRole('heading', { level: 1, name: /^Pedido SP-/ });
  await expect(heading).toBeVisible();
  return (await heading.innerText()).replace('Pedido ', '');
}

async function openInPanel(page: Page, reference: string): Promise<void> {
  await page.goto(`/admin/pedidos?q=${reference}`);
  await page.getByRole('link', { name: reference }).click();
  await expect(page.getByRole('heading', { level: 1, name: reference })).toBeVisible();
}

async function quote(page: Page, product: string, quantity: string, shipping: string) {
  await page.getByRole('button', { name: 'Preparar cotización' }).click();
  await fill(page.getByLabel(product), quantity);
  await fill(page.getByLabel('Costo del envío en Bs'), shipping);
  await page.getByRole('button', { name: 'Enviar cotización' }).click();
  await expect(page.getByText('Cotización enviada.')).toBeVisible();
}

async function confirm(page: Page, button: string): Promise<void> {
  await page.getByRole('button', { name: button }).click();
  await page.getByRole('dialog').getByRole('button', { name: button }).click();
}

test('un pedido de invitado llega hasta la entrega con el total exacto', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const { page: panel, product } = await seller(browser, info);
  const reference = await order(page, product.slug, 3, 'Enviar pedido como invitado');
  const token = new URL(page.url()).hash.slice(1);
  const headers = { Authorization: `Bearer ${token}` };
  expect((await page.request.get(`${PRIVATE}/qr`, { headers })).status()).toBe(409);

  await openInPanel(panel, reference);
  await quote(panel, product.name, '2', '15,05');
  // Aceptar es lo único que muestra el QR.
  expect((await page.request.get(`${PRIVATE}/qr`, { headers })).status()).toBe(409);
  await page.reload();
  await expect(page.getByText('2 en lugar de 3.')).toBeVisible();
  await expect(page.getByTestId('amount')).toHaveText(/Bs\s2\.315,25/);

  // El vendedor cambia la cotización mientras el cliente la mira.
  await quote(panel, product.name, '2', '20');
  await page.getByRole('button', { name: 'Aceptar el total' }).click();
  await expect(page.getByRole('alert')).toContainText('Te enviamos otra cotización');
  await expect(page.getByTestId('amount')).toHaveText(/Bs\s2\.320,20/);
  await page.getByRole('button', { name: 'Aceptar el total' }).click();
  const qr = page.getByTestId('qr');
  await expect(qr).toBeVisible();
  expect(await qr.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(400);
  await expect(page.getByTestId('cash')).toContainText(/Bs\s2\.320,20/);
  expect((await page.request.get(`${PRIVATE}/qr`)).status()).toBe(404);

  await openInPanel(panel, reference);
  await panel.getByRole('button', { name: 'Registrar pago' }).click();
  const dialog = panel.getByRole('dialog');
  await dialog.getByLabel('Con QR').check();
  await fill(dialog.getByLabel('Monto en Bs'), '2320');
  await dialog.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(dialog.getByText('El abono debe ser de')).toBeVisible();
  await fill(dialog.getByLabel('Monto en Bs'), '2320,20');
  await dialog.getByRole('button', { name: 'Registrar pago' }).dblclick();
  await expect(panel.getByRole('heading', { name: 'Prepara la entrega' })).toBeVisible();
  await expect(panel.getByText('Pago verificado')).toHaveCount(1);
  expect((await page.request.get(`${PRIVATE}/qr`, { headers })).status()).toBe(409);

  await confirm(panel, 'Registrar envío');
  await expect(panel.getByRole('heading', { name: 'Va en camino' })).toBeVisible();
  await confirm(panel, 'Registrar entrega');
  await expect(panel.getByRole('heading', { name: 'Pedido entregado' })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('status')).toHaveText('Entregado.');
  await expect(page.getByTestId('total')).toHaveText(/Bs\s2\.320,20/);
  await panel.context().close();
});

test('con cuenta se acepta y se ve el QR incluso si se reemplazó el enlace', async ({
  page,
  browser,
}, info) => {
  test.slow();
  const { page: panel, product } = await seller(browser, info);
  const email = `${unique('paga', info)}@saludplena.test`;
  await page.goto('/registro');
  await fill(page.getByLabel('Nombre'), 'Cliente de Prueba');
  await fill(page.getByLabel('Correo'), email);
  await fill(page.getByLabel('Contraseña', { exact: true }), PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.goto(await linkFromEmail(page.request, email, 'Confirma tu correo'));
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Correo confirmado' })).toBeVisible();
  await page.goto('/iniciar-sesion');
  await fill(page.getByLabel('Correo'), email);
  await fill(page.getByLabel('Contraseña', { exact: true }), PASSWORD);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeVisible();
  const reference = await order(page, product.slug, 1, 'Enviar pedido');
  const link = page.url();

  await openInPanel(panel, reference);
  await quote(panel, product.name, '1', '0');
  await panel.getByRole('button', { name: 'Crear otro enlace' }).click();
  await panel.getByRole('dialog').getByRole('button', { name: 'Crear enlace' }).click();
  const fresh = await panel.getByTestId('private-link').innerText();

  // El enlace anterior dejó de abrir; el nuevo abre sin sesión y la cuenta no depende de ninguno.
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(new URL(link).pathname + new URL(link).hash);
  await expect(
    guest.getByRole('heading', { name: 'Este enlace no abre ningún pedido' }),
  ).toBeVisible();
  await guest.goto('/');
  await guest.goto(new URL(fresh).pathname + new URL(fresh).hash);
  await expect(guest.getByRole('heading', { name: `Pedido ${reference}` })).toBeVisible();

  await page.goto('/mi-cuenta/pedidos');
  await page.getByRole('link', { name: reference }).click();
  await page.getByRole('button', { name: 'Aceptar el total' }).click();
  await expect(page.getByTestId('qr')).toBeVisible();
  const api = `/api/v1/customer/orders/${new URL(page.url()).pathname.split('/').pop()}`;
  expect((await guest.request.get(`${api}/qr`)).status()).toBe(401);

  // Sin el plazo vencido no se marca como vencido; cancelado, ya no se puede cobrar.
  const path = `/api/v1/admin${new URL(panel.url()).pathname.replace('/admin/pedidos', '/orders')}`;
  const { version } = await (await panel.request.get(path)).json();
  const post = async (action: string, data: object) =>
    panel.request.post(`${path}/${action}`, { data, headers: await csrfHeader(panel) });
  expect((await post('expire', { version })).status()).toBe(409);
  expect((await post('ship', { version })).status()).toBe(409);
  expect((await post('cancel', { version, reason: 'Prueba' })).status()).toBe(200);
  const amount = { method: 'BANK', amount: '1150.10', version: version + 1 };
  expect((await post('payments/verify', amount)).status()).toBe(409);
  await page.reload();
  await expect(page.getByTestId('status')).toHaveText('Cancelado.');
  await guest.context().close();
  await panel.context().close();
});
