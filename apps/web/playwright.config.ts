import { defineConfig } from '@playwright/test';

const ci = !!process.env['CI'];
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: ci ? 2 : 3,
  retries: ci ? 1 : 0,
  timeout: 20_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4200',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    // En Windows usa Edge, ya instalado; así no hay que descargar otro navegador.
    ...(process.platform === 'win32' && { channel: 'msedge' }),
    // Grabar las trazas de todas las pruebas alarga el cierre del navegador hasta agotar el tiempo.
    trace: ci ? 'on-first-retry' : 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'sesion', testMatch: /session\.setup\.ts/, teardown: 'limpieza' },
    { name: 'limpieza', testMatch: /session\.teardown\.ts/ },
    {
      name: 'app',
      testMatch: /\.spec\.ts/,
      dependencies: ['sesion'],
      use: { storageState: 'test-results/.sesion.json' },
    },
  ],
  webServer: {
    command: 'npm run dev',
    cwd: '../..',
    url: 'http://127.0.0.1:4200/api/v1/health',
    reuseExistingServer: !ci,
    timeout: 90_000,
  },
});
