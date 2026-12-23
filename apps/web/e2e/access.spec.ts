import { expect, test } from '@playwright/test';
import { fillLogin, signIn } from './people';

test.describe('sin sesión', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('pide entrar y vuelve a la página que se quería ver', async ({ page }) => {
    await page.goto('/labores?kind=riego');
    await expect(page).toHaveURL(/entrar\?volver=/);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Escribe un correo válido')).toBeVisible();
    await expect(page.getByLabel('Correo', { exact: true })).toBeFocused();
    await fillLogin(page, 'propietaria@ejemplo.test', 'otra contraseña');
    await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no son correctos');
    await fillLogin(page, 'propietaria@ejemplo.test', 'finca-de-ejemplo');
    await expect(page).toHaveURL(/labores\?kind=riego/);
    await page.getByRole('link', { name: /Mi cuenta/ }).click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await page.goto('/');
    await expect(page).toHaveURL(/entrar/);
  });

  test('quien solo consulta no ve ventas ni equipo, ni completa tareas', async ({ page }) => {
    await signIn(page, 'consulta');
    await expect(page.getByRole('heading', { name: 'Tareas' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ventas' })).toHaveCount(0);
    await expect(page.getByText('Pendiente de cobro')).toHaveCount(0);
    await expect(page.getByRole('checkbox').first()).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Equipo' })).toHaveCount(0);
    await page.goto('/equipo');
    await expect(page).toHaveURL(/:4200\/$/);
    await page.goto('/empresa');
    await expect(page.getByText('Solo un propietario puede cambiar estos datos.')).toBeVisible();
  });

  test('en el móvil no hay desbordes en la entrada', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto('/entrar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  });
});

test('alta, primer acceso y baja de una persona', async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@ejemplo.test`;
  await page.goto('/equipo');
  await page.getByRole('button', { name: 'Añadir persona' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill('Persona de prueba');
  await dialog.getByLabel('Correo').fill(email);
  await dialog.getByRole('button', { name: 'Añadir' }).click();
  const temporary = (await dialog.locator('code').textContent())!;
  await dialog.getByRole('button', { name: 'Hecho' }).click();
  const row = page.getByRole('listitem').filter({ hasText: email });
  await expect(row).toContainText('Todavía usa la contraseña temporal');

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const other = await context.newPage();
  await signIn(other, email, temporary);
  await expect(other.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
  await other.goto('/parcelas');
  await expect(other).toHaveURL(/contrasena/);
  await other.getByLabel('Contraseña temporal', { exact: true }).fill(temporary);
  await other.getByLabel('Contraseña nueva', { exact: true }).fill('una contraseña mía');
  await other.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(other.getByRole('heading', { name: 'Finca Los Quejigos' })).toBeVisible();

  await row.getByRole('button', { name: 'Dar de baja' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Dar de baja' }).click();
  await expect(row).toContainText('De baja, sin acceso');
  await other.getByRole('link', { name: 'Labores' }).click();
  await expect(other).toHaveURL(/entrar/);
  await context.close();
});

test('la unidad de superficie de la empresa cambia los planos', async ({ page }) => {
  // Respuestas simuladas, para no cambiar la empresa que usan las demás pruebas.
  await page.route('**/api/v1/organization', async (r) => {
    if (r.request().method() !== 'PATCH') return r.continue();
    expect(r.request().headers()['x-csrf-token']).toBeTruthy();
    await r.fulfill({ json: r.request().postDataJSON() });
  });
  await page.goto('/empresa');
  await page.getByLabel('Unidad de superficie').selectOption('m2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status')).toContainText('Datos guardados');
  await page.getByRole('link', { name: 'Parcelas' }).click();
  await expect(page.getByRole('button', { name: /^Huerto de Casa.*m²/ }).first()).toBeVisible();
});
