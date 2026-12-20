import { APIRequestContext, Browser, Locator, Page, TestInfo, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const BOOTSTRAP_FILE =
  process.env['BOOTSTRAP_PASSWORD_FILE'] ?? '/run/secrets/bootstrap_admin_password';
const MAILPIT = process.env['MAILPIT_URL'] ?? 'http://mailpit:8025';

export const bootstrapPassword = () => readFileSync(BOOTSTRAP_FILE, 'utf8').trim();
/** Contraseña definitiva del administrador de la base desechable de pruebas. */
export const adminPassword = () => `${bootstrapPassword()}-e2e`;

/** Nombre único por navegador, repetición y reintento: todos comparten la misma base. */
export function unique(prefix: string, info: TestInfo): string {
  return `${prefix}-${info.project.name}-${info.repeatEachIndex}${info.retry}-${Date.now().toString(36)}`;
}

/**
 * Rellena y comprueba que el texto quedó escrito. En Firefox, el relleno automático se pierde a veces si
 * ocurre en los primeros milisegundos tras pintar la página (3 de 150; con teclado, 0 de 360).
 */
export async function fill(field: Locator, value: string): Promise<void> {
  await expect(async () => {
    await field.fill(value);
    await expect(field).toHaveValue(value, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

export async function loginToPanel(page: Page, username: string, password: string): Promise<void> {
  await page.goto('/admin/iniciar-sesion');
  await fill(page.getByLabel('Usuario o correo'), username);
  await fill(page.getByLabel('Contraseña', { exact: true }), password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

/** En móvil el menú está plegado. */
export async function openMenu(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Menú' });
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
  }
}

/** Espera el correo y devuelve la ruta (con su fragmento) del enlace que contiene. */
export async function linkFromEmail(
  request: APIRequestContext,
  to: string,
  subject: string,
): Promise<string> {
  let link = '';
  await expect(async () => {
    const search = await request.get(`${MAILPIT}/api/v1/search`, {
      params: { query: `to:"${to}" subject:"${subject}"` },
    });
    const { messages } = await search.json();
    expect(messages.length).toBeGreaterThan(0);
    const message = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
    const url = /https:\/\/\S+#token=\S+/.exec(message.Text)?.[0];
    expect(url).toBeTruthy();
    link = url!.replace(/^https:\/\/[^/]+/, '');
  }).toPass({ timeout: 20_000 });
  return link;
}

type Multipart = NonNullable<NonNullable<Parameters<APIRequestContext['post']>[1]>['multipart']>;

/** Imagen real y distinta en cada llamada (la API guarda una sola vez el mismo archivo). */
export async function png(
  browser: Browser,
  width: number,
  height: number,
  text: string,
): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0;height:100vh;background:linear-gradient(120deg,#7a1f5c,#f3c98b)">
       <p style="font:2rem sans-serif;margin:1rem;color:#fff">${text} ${width}</p>`,
  );
  const image = await page.screenshot({ type: 'png' });
  await page.close();
  return image;
}

export async function upload(page: Page, field: string, buffer: Buffer): Promise<void> {
  const group = page.getByRole('group', { name: field });
  await group
    .locator('input[type=file]')
    .setInputFiles({ name: 'prueba.png', mimeType: 'image/png', buffer });
  await expect(group.getByRole('img')).toBeVisible({ timeout: 30_000 });
}

export async function createBrand(page: Page, name: string, currency: string, rate?: string) {
  await page.goto('/admin/marcas/nueva');
  await fill(page.getByLabel('Nombre'), name);
  await page.getByLabel('Moneda de sus precios').selectOption({ label: currency });
  if (rate) {
    await fill(page.getByLabel(/Tipo de cambio/), rate);
  }
  const slug = await page.getByLabel('Dirección en la tienda').inputValue();
  await page.getByRole('button', { name: 'Crear marca' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  return slug;
}

export async function postAsPanel(page: Page, url: string, multipart: Multipart) {
  return page.request.post(url, { headers: await csrfHeader(page), multipart });
}

export async function csrfHeader(page: Page): Promise<Record<string, string>> {
  const cookie = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN');
  return { 'X-XSRF-TOKEN': cookie!.value };
}
