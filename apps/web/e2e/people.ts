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

/** Llama a la API con la sesión de la página, para preparar y limpiar datos. */
export async function api<T>(page: Page, method: string, path: string, data?: unknown): Promise<T> {
  const session = await page.request.get('/api/v1/auth/session');
  const { csrfToken } = (await session.json()) as { csrfToken: string };
  const response = await page.request.fetch(`/api/v1${path}`, {
    method,
    headers: { 'X-CSRF-Token': csrfToken },
    ...(data !== undefined && { data }),
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
  return (response.status() === 204 ? null : await response.json()) as T;
}

/** Sustituye la foto aérea por un punto gris: las pruebas no dependen del servidor del IGN. */
export const noTiles = (page: Page) =>
  page.route('https://www.ign.es/**', (r) =>
    r.fulfill({
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNsaGj4DwAFhAKAjM1mJgAAAABJRU5ErkJggg==',
        'base64',
      ),
    }),
  );
