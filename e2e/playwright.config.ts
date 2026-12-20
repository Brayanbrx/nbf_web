import { defineConfig, devices } from '@playwright/test';

/**
 * Se ejecuta dentro del servicio `e2e` de compose.test.yaml, en la misma red que el gateway.
 * BASE_URL apunta al gateway del proyecto de pruebas (configuración de producción, con la CA interna
 * de Caddy: las cookies de sesión exigen HTTPS).
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // La base, el codificador de imágenes y los navegadores comparten el mismo entorno Docker.
  workers: process.env['CI'] ? 2 : undefined,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env['BASE_URL'] ?? 'https://localhost:8443',
    ignoreHTTPSErrors: true,
    locale: 'es-BO',
    timezoneId: 'America/La_Paz',
    trace: 'retain-on-failure',
  },
  projects: [
    // Primer acceso del administrador inicial: se hace una sola vez, antes que los navegadores.
    { name: 'setup', testMatch: /.*\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'] },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, dependencies: ['setup'] },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, dependencies: ['setup'] },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, dependencies: ['setup'] },
  ],
});
