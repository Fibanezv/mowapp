import { execSync } from 'node:child_process';
import { test as teardown } from '@playwright/test';

teardown.use({ storageState: 'test-results/.sesion.json' });

// Las personas no se pueden borrar desde la aplicación, así que se quitan de la base local.
teardown('cerrar la sesión y quitar las personas de prueba', async ({ request }) => {
  const session = await request.get('/api/v1/auth/session');
  if (session.ok()) {
    const { csrfToken } = (await session.json()) as { csrfToken: string };
    await request.post('/api/v1/auth/logout', { headers: { 'X-CSRF-Token': csrfToken } });
  }
  execSync('npx tsx prisma/remove-test-people.ts', { cwd: '../api', stdio: 'inherit' });
});
