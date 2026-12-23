import { expect, type Page } from '@playwright/test';

/** Personas y contraseña de los datos de ejemplo (`apps/api/prisma/seed.ts`). */
export const PASSWORD = 'finca-de-ejemplo';
export async function signIn(page: Page, who: string, password = PASSWORD) {
  await page.goto('/entrar');
  await fillLogin(page, who.includes('@') ? who : `${who}@ejemplo.test`, password);
  await expect(page).not.toHaveURL(/entrar/);
}
export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Correo', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}
