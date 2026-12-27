import { expect, test } from '@playwright/test';
import { fillLogin, signIn } from './people';

test.describe('sin sesión', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('pide entrar y vuelve a la página que se quería ver', async ({ page }) => {
    await page.goto('/campo/labores/detalle?kind=riego');
    await expect(page).toHaveURL(/entrar\?volver=/);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Escribe un correo válido')).toBeVisible();
    await expect(page.getByLabel('Correo', { exact: true })).toBeFocused();
    await fillLogin(page, 'propietaria@ejemplo.test', 'otra contraseña');
    await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no son correctos');
    await fillLogin(page, 'propietaria@ejemplo.test', 'finca-de-ejemplo');
    await expect(page).toHaveURL(/labores\/detalle\?kind=riego/);
    await page.getByRole('button', { name: /^Cuenta de/ }).click();
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await page.goto('/');
    await expect(page).toHaveURL(/entrar/);
  });

  test('quien solo consulta no ve ventas ni equipo, ni completa tareas', async ({ page }) => {
    await signIn(page, 'consulta');
    await expect(page.locator('mw-task-calendar')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Añadir tarea' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Ventas' })).toHaveCount(0);
    await expect(page.getByText('Pendiente de cobro')).toHaveCount(0);
    await expect(page.getByRole('checkbox').first()).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Equipo' })).toHaveCount(0);
    await page.goto('/equipo');
    await expect(page).toHaveURL(/:4200\/$/);
    await page.goto('/empresa');
    await expect(page).toHaveURL(/empresa\/datos$/);
    await expect(page.getByRole('main').getByRole('navigation')).toHaveCount(0);
    await expect(page.getByText('Solo un propietario puede cambiar estos datos.')).toBeVisible();
  });

  for (const [width, height] of [
    [1920, 910],
    [1366, 650],
    [768, 1024],
    [390, 844],
  ] as const)
    test(`la entrada cabe entera y centrada a ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/entrar');
      const form = page.locator('form');
      await expect(form).toBeVisible();
      const extra = await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        return [scrollWidth - innerWidth, scrollHeight - innerHeight];
      });
      expect(extra).toEqual([0, 0]);
      const box = (await form.boundingBox())!;
      expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(2);
    });
});

test('alta, primer acceso y baja de una persona', async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@ejemplo.test`;
  await page.goto('/equipo/detalle');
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
  await other.goto('/campo');
  await expect(other).toHaveURL(/contrasena/);
  await other.getByLabel('Contraseña temporal', { exact: true }).fill(temporary);
  await other.getByLabel('Contraseña nueva', { exact: true }).fill('una contraseña mía');
  await other.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(other.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await row.getByRole('button', { name: 'Dar de baja' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Dar de baja' }).click();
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
  await page.goto('/empresa/datos');
  // Se consultan y, quien puede, los cambia en la misma ficha.
  const data = page.getByRole('region', { name: 'Datos de la empresa' });
  await expect(data).toContainText('Hectáreas');
  await expect(data.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar datos' }).click();
  await page.getByLabel('Unidad de superficie').selectOption('m2');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status')).toContainText('Datos guardados');
  await page.getByRole('link', { name: 'Campo', exact: true }).click();
  await page
    .getByRole('link', { name: /Parcelas/ })
    .first()
    .click();
  await expect(page.getByRole('link', { name: /^Huerto de Casa.*m²/ }).first()).toBeVisible();
});

test('en el móvil los diálogos dejan margen y se puede volver', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/equipo');
  await page.getByRole('button', { name: 'Añadir persona' }).click();
  const dialog = page.locator('mw-member-dialog');
  // Recién abierto, durante un instante todavía no está en su sitio.
  await expect.poll(async () => (await dialog.boundingBox())!.x).toBeGreaterThanOrEqual(15);
  const box = (await dialog.boundingBox())!;
  expect(390 - box.x - box.width).toBeGreaterThanOrEqual(15);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  // En la barra están las secciones; las páginas de cada una, arriba.
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link')).toHaveText([
    'Dashboard',
    'Agenda',
    'Campo',
    'Almacén',
    'Empresa',
  ]);
  const pages = page.getByRole('navigation', { name: 'Páginas de Empresa' });
  await expect(pages.getByRole('link', { name: 'Equipo' })).toHaveAttribute('aria-current', 'page');
  await expect(pages.getByRole('link', { name: 'Equipo' })).toBeInViewport({ ratio: 0.95 });
  await pages.getByRole('link', { name: 'Ventas' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ventas');
});

test('Equipo tiene su resumen y una ficha para cada persona', async ({ page }) => {
  await page.goto('/equipo');
  const main = page.getByRole('main');
  const metrics = main.getByRole('region', { name: 'Trabajo anotado' });
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText([
    'Horas anotadas',
    'Labores anotadas',
    'Tareas hechas',
  ]);
  await main.getByRole('link', { name: 'Personas', exact: true }).click();
  const people = main.getByRole('list', { name: 'Personas' });
  await people.getByRole('link', { name: /Nuria Pons/ }).click();
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Nuria Pons');
  await expect(main.getByLabel('Función').locator('option:checked')).toHaveText('Campo');
  const tabs = main.getByRole('navigation', { name: 'Ficha de la persona' });
  await tabs.getByRole('link', { name: 'Labores' }).click();
  await expect(page).toHaveURL(/labores$/);
  await expect(main.locator('tbody tr').first()).toBeVisible();
  await tabs.getByRole('link', { name: 'Tareas' }).click();
  await expect(main.getByRole('region', { name: 'Tareas' })).toContainText('Nuria Pons');
});

test('Empresa reúne sus páginas y quien vende solo ve las suyas', async ({ page, browser }) => {
  await page.goto('/empresa');
  const main = page.getByRole('main');
  const accesses = main.getByRole('navigation', { name: 'Páginas de Empresa' }).getByRole('link');
  await expect(accesses).toHaveCount(5);
  const metrics = main.getByRole('region', { name: 'Ventas, costes y resultado' });
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText(['Ventas', 'Costes', 'Resultado']);
  await metrics.getByRole('link', { name: 'Resultado' }).click();
  await expect(page).toHaveURL(/empresa\/detalle/);
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    'Costes por finca',
    'Proveedores',
    'Ventas por producto',
    'Clientes',
    'Equipo',
  ]);
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const other = await context.newPage();
  await signIn(other, 'ventas');
  await other.goto('/empresa');
  await expect(
    other.getByRole('main').getByRole('navigation', { name: 'Páginas de Empresa' }).getByRole('link'),
  ).toHaveCount(2);
  await expect(other.getByRole('region', { name: 'Pedidos y ventas' })).toBeVisible();
  await other.goto('/empresa/detalle');
  await expect(other.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Ventas por producto',
    'Clientes',
  ]);
  await context.close();
});
