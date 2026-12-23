import { test as setup } from '@playwright/test';
import { signIn } from './people';

setup('entrar', async ({ page }) => {
  await signIn(page, 'propietaria');
  await page.context().storageState({ path: 'test-results/.sesion.json' });
});
