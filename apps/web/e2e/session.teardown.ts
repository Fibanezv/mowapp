import { execSync } from 'node:child_process';
import { test as teardown } from '@playwright/test';

// Las personas no se pueden borrar desde la aplicación, así que se quitan de la base local.
teardown('quitar las personas de prueba', () => {
  execSync('npx tsx prisma/remove-test-people.ts', { cwd: '../api', stdio: 'inherit' });
});
