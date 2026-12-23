import { expect, test } from '@playwright/test';
import type { PlotView } from '@mowapp/shared';
import { api, noTiles } from './people';

test('elegir una parcela filtra el panel y se puede quitar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Finca Los Quejigos');
  const plots = page.getByRole('group', { name: 'Plano de parcelas' }).getByRole('button');
  // Las dibujadas: en la base local puede haber más que las de ejemplo.
  const listed = await api<PlotView[]>(page, 'GET', '/plots');
  await expect(plots).toHaveCount(listed.filter((p) => p.ring.length).length);
  const hours = page.locator('mw-hours .figure');
  const all = await hours.textContent();
  await page.getByRole('button', { name: /^Carrascal Alto/ }).focus();
  await page.keyboard.press('Enter');
  await expect(hours).not.toHaveText(all!);
  await page.getByRole('button', { name: /Quitar la selección/ }).click();
  await expect(hours).toHaveText(all!);
});

test('cada parcela se dibuja con sus plantas', async ({ page }) => {
  await page.goto('/campo');
  await page
    .getByRole('button', { name: /^Huerto de Casa/ })
    .first()
    .click();
  const sheet = page.getByRole('region', { name: 'Ficha de Huerto de Casa' });
  await expect(sheet.getByText('Hortícolas')).toBeVisible();
  expect(await sheet.locator('mw-plot-plan path').count()).toBeGreaterThan(8);
  await page
    .getByRole('button', { name: /^Viña Vieja/ })
    .first()
    .click();
  await expect(page.getByText('No hay riegos registrados.')).toBeVisible();
});

test('completar una tarea se guarda y se puede deshacer', async ({ page }) => {
  await page.goto('/');
  const task = page.getByRole('checkbox', { name: /Pedir analítica/ });
  await expect(task).toHaveAttribute('aria-checked', 'false');
  await task.click();
  await expect(page.locator('mw-toasts')).toContainText('Hecho');
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(task).toHaveAttribute('aria-checked', 'false');
});

test('si el servidor falla, la tarea vuelve a su estado', async ({ page }) => {
  await page.route('**/api/v1/tasks/*', (r) => r.fulfill({ status: 500, json: {} }));
  await page.goto('/');
  const task = page.getByRole('checkbox', { name: /Limpiar destilador/ });
  await task.click();
  await expect(page.locator('mw-toasts')).toContainText('No se ha podido guardar');
  await expect(task).toHaveAttribute('aria-checked', 'false');
});

test('las labores se filtran y ordenan desde la dirección', async ({ page }) => {
  await page.goto('/labores');
  await page.getByRole('button', { name: 'Riego', exact: true }).click();
  await expect(page).toHaveURL(/kind=riego/);
  await expect(page.locator('tbody tr').first()).toContainText('Riego');
  await page.getByRole('button', { name: 'Página siguiente' }).click();
  await expect(page.getByText(/^13–24 de/)).toBeVisible();
  await page.getByRole('searchbox').fill('goteo');
  await expect(page).toHaveURL(/q=goteo/);
  await expect(page).not.toHaveURL(/page=/);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('Nada con estos filtros')).toBeVisible();
});

test('el buscador rápido lleva a una parcela con el teclado', async ({ page }) => {
  // Respuesta lenta a propósito: Intro llega antes que las parcelas.
  await page.route('**/api/v1/dashboard', async (r) => {
    await new Promise((done) => setTimeout(done, 800));
    await r.continue();
  });
  await page.goto('/sistema');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Buscar' }).fill('vina');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/campo/);
  await expect(page.getByRole('heading', { name: 'Viña Vieja' })).toBeVisible();
});

for (const path of [
  '/',
  '/hoy',
  '/agenda',
  '/agenda?vista=semana',
  '/agenda?vista=lista',
  '/campo',
  '/campo/parcelas/nueva',
  '/campo/cultivos',
  '/campo/campanas',
  '/campo/fincas',
  '/labores',
  '/labores/cosechas',
  '/almacen',
  '/almacen/movimientos',
  '/almacen/lotes',
  '/ventas',
  '/ventas?payment=pending&from=2026-01-01',
  '/ventas/clientes',
  '/costes',
  '/costes?por=cultivo&from=2026-01-01&to=2026-12-31',
  '/costes/gastos',
  '/costes/compras',
  '/costes/proveedores',
  '/?from=2025-01-01&to=2026-12-31',
  '/mas',
  '/equipo',
  '/empresa',
  '/cuenta',
  '/sistema',
])
  for (const width of [360, 768, 1100, 1920])
    test(`sin desbordes ni errores en ${path} a ${width} px`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await noTiles(page);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
