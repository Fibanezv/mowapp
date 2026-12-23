import { expect, test } from '@playwright/test';
import type { ActivityView, Page as Paged, PlotView } from '@mowapp/shared';
import { api, noTiles } from './people';

test('elegir una parcela filtra el panel y se puede quitar', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Todas las fincas');
  const plots = page.getByRole('group', { name: /^Plano de parcelas/ }).getByRole('button');
  // Las dibujadas: en la base local puede haber más que las de ejemplo.
  const listed = await api<PlotView[]>(page, 'GET', '/plots');
  await expect(plots).toHaveCount(listed.filter((p) => p.ring.length).length);
  const hours = page.locator('mw-hours .figure');
  const all = await hours.textContent();
  await page.getByRole('button', { name: /^Carrascal Alto/ }).focus();
  await page.keyboard.press('Enter');
  await expect(hours).not.toHaveText(all!);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Carrascal Alto');
  await page.getByRole('button', { name: 'Todas las fincas' }).click();
  await expect(hours).toHaveText(all!);
});

test('el panel baja de la empresa a la finca y a la parcela', async ({ page }) => {
  await page.goto('/');
  const title = page.getByRole('heading', { level: 1 });
  const tasks = page.getByRole('checkbox');
  await expect(page.getByRole('region', { name: /^Finca / })).toHaveCount(2);
  const all = await tasks.count();
  await page.getByRole('button', { name: 'Las Vegas' }).click();
  await expect(title).toHaveText('Las Vegas');
  await expect(page.getByRole('button', { name: /^Carrascal Alto/ })).toHaveCount(0);
  expect(await tasks.count()).toBeLessThan(all);
  await expect(
    page.getByRole('combobox', { name: 'Parcela' }).getByRole('option', { name: 'El Llano' }),
  ).toBeAttached();
  await expect(
    page.getByRole('combobox', { name: 'Parcela' }).getByRole('option', { name: 'Viña Vieja' }),
  ).toHaveCount(0);

  // La finca se recuerda, y el detalle de las horas se abre con ella.
  await page.reload();
  await expect(title).toHaveText('Las Vegas');
  await page.getByRole('link', { name: 'Horas de trabajo' }).click();
  await expect(page).toHaveURL(/farmId=/);
  await expect(page.getByRole('combobox', { name: 'Finca' })).toHaveValue(/.+/);
  await page.goBack();

  await page.getByRole('combobox', { name: 'Parcela' }).selectOption({ label: 'Lavandar' });
  await expect(title).toHaveText('Lavandar');
  await page.getByRole('button', { name: 'Las Vegas' }).click();
  await expect(title).toHaveText('Las Vegas');
  await page.getByRole('combobox', { name: 'Finca' }).selectOption('');
  await expect(title).toHaveText('Todas las fincas');
});

test('lo que se guarda mientras una lista carga también aparece', async ({ page }) => {
  const notes = `Guardada a la vez ${Date.now()}`;
  let release = () => {};
  const saved = new Promise<void>((done) => (release = done));
  let first = true;
  // La primera respuesta sale del servidor antes de guardar y llega después.
  await page.route(/\/api\/v1\/activities(\?|$)/, async (r) => {
    if (!first || r.request().method() !== 'GET') return r.continue();
    first = false;
    const response = await r.fetch();
    await saved;
    await r.fulfill({ response });
  });
  await page.goto('/labores');
  await page.getByRole('button', { name: 'Anotar labor' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await dialog.getByLabel('Horas').fill('1');
  await dialog.getByLabel('Notas').fill(notes);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  release();
  const row = page.locator('tbody tr').filter({ hasText: notes });
  await expect(row).toBeVisible();
  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(notes)}`);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);
});

test('la cabecera cambia el modo y da acceso a la cuenta', async ({ page }) => {
  await page.goto('/almacen');
  const header = page.getByRole('banner');
  await header.getByRole('button', { name: 'Cambiar a modo oscuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await header.getByRole('button', { name: /^Cuenta de/ }).click();
  await expect(header.getByText('propietaria@ejemplo.test')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(header.getByRole('link', { name: 'Mi cuenta' })).toHaveCount(0);
  await header.getByRole('button', { name: /^Cuenta de/ }).click();
  await header.getByRole('link', { name: 'Mi cuenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mi cuenta');
  await header.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused();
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
