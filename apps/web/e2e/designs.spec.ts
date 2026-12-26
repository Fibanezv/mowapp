import { expect, test } from '@playwright/test';

test('se elige el diseño al crear y se guarda con el elemento', async ({ page }) => {
  let sent: { design?: string | null } = {};
  await page.route('**/api/v1/crops', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    sent = r.request().postDataJSON() as typeof sent;
    await r.fulfill({ status: 422, json: { message: 'Sin guardar' } });
  });
  await page.goto('/campo/cultivos');
  await page.getByRole('main').getByRole('button', { name: 'Nuevo cultivo' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Nombre').fill('Azafrán');
  const design = form.getByRole('group', { name: 'Diseño' });
  await expect(design).toContainText('Automático');
  await design.getByRole('button', { name: 'Cambiar diseño' }).click();
  await design.getByRole('radio', { name: 'Terrazas' }).check({ force: true });
  await expect(design).toContainText('Elegido a mano');
  await form.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(() => sent.design).toBe('terrazas');
});
