import { expect, type Page, test } from '@playwright/test';

const tile = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);

test('elegir una parcela filtra el resto del panel', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Finca Los Quejigos');
  await expect(page.locator('.plot')).toHaveCount(8);
  await page
    .locator('.plot', { hasNot: page.locator('text') })
    .first()
    .focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.plot[aria-pressed="true"]')).toHaveCount(1);
  await expect(tile(page, 'Agua')).toContainText('Carrascal Alto');
  await page.getByRole('button', { name: 'Quitar la selección' }).click();
  await expect(tile(page, 'Agua')).toContainText('Toda la finca');
});

test('completar una tarea se guarda y se puede deshacer', async ({ page }) => {
  await page.goto('/');
  const task = page.getByRole('checkbox', { name: /Pedir analítica/ });
  await expect(task).toHaveAttribute('aria-checked', 'false');
  await task.click();
  await expect(page.getByRole('status')).toContainText('Hecho');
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
  await expect(page.getByRole('status')).toContainText('No se ha podido guardar');
  await expect(task).toHaveAttribute('aria-checked', 'false');
});

test('el panel se personaliza, se recuerda y se restablece', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Editar panel' }).click();
  await page.getByRole('button', { name: 'Quitar Agua' }).click();
  await expect(tile(page, 'Agua')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mover Cielo' }).press('Shift+ArrowDown');
  await expect(tile(page, 'Cielo')).toHaveAttribute('gs-h', '9');

  const grip = page.getByRole('button', { name: 'Mover Hoy en el campo' });
  await grip.scrollIntoViewIfNeeded();
  const from = (await grip.boundingBox())!;
  await page.mouse.move(from.x + 60, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 300, from.y + 24, { steps: 6 });
  await page.mouse.move(from.x + 560, from.y + 24, { steps: 12 });
  await page.mouse.up();
  await expect(tile(page, 'Hoy en el campo')).not.toHaveAttribute('gs-x', '0');

  await page.reload();
  await expect(tile(page, 'Cielo')).toHaveAttribute('gs-h', '9');
  await expect(tile(page, 'Hoy en el campo')).not.toHaveAttribute('gs-x', '0');
  await expect(tile(page, 'Agua')).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar panel' }).click();
  await page.getByRole('button', { name: 'Agua', exact: true }).click();
  await expect(tile(page, 'Agua')).toBeVisible();
  await page.getByRole('button', { name: 'Restablecer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restablecer' }).click();
  await expect(tile(page, 'Cielo')).toHaveAttribute('gs-h', '8');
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
  await expect(page).toHaveURL(/parcelas/);
  await expect(page.getByRole('heading', { name: 'Historial de Viña Vieja' })).toBeVisible();
});

for (const path of ['/', '/parcelas', '/labores', '/sistema'])
  for (const width of [360, 768, 1100])
    test(`sin desbordes ni errores en ${path} a ${width} px`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
