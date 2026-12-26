import { expect, test } from '@playwright/test';
import type { NoticeView } from '@mowapp/shared';

/** Respuestas simuladas: lo leído es de cada persona y las pruebas comparten la suya. */
const notice = (more: Partial<NoticeView>): NoticeView => ({
  id: 'system:welcome',
  source: 'system',
  kind: 'welcome',
  title: 'Primeros pasos en Mowapp',
  text: 'Lo básico para empezar.',
  date: '2026-12-01',
  link: null,
  action: null,
  urgent: false,
  read: false,
  steps: [
    { title: 'Dibuja tus parcelas', link: '/campo/parcelas', done: true },
    { title: 'Da acceso a tu equipo', link: '/equipo', done: false },
  ],
  ...more,
});
const LATE = notice({
  id: 'task:1',
  source: 'daily',
  kind: 'task',
  title: 'Reparar vallado',
  text: 'Tarea atrasada.',
  link: '/agenda?vista=semana&dia=2026-12-01',
  action: 'Ver en la agenda',
  urgent: true,
  steps: [],
});

test.beforeEach(async ({ page }) => {
  let notices = [LATE, notice({})];
  await page.route('**/api/v1/notices', (r) => r.fulfill({ json: notices }));
  await page.route('**/api/v1/notices/read', async (r) => {
    const { ids, read } = r.request().postDataJSON() as { ids: string[]; read: boolean };
    notices = notices.map((n) => (ids.includes(n.id) ? { ...n, read } : n));
    await r.fulfill({ status: 204 });
  });
});

test('la campana cuenta lo que falta por leer y lleva a cada aviso', async ({ page }) => {
  await page.goto('/');
  const header = page.getByRole('banner');
  const bell = header.getByRole('button', { name: /^Avisos/ });
  await expect(bell).toHaveAccessibleName('Avisos, 2 sin leer');
  // A la izquierda del buscador, también en el móvil.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const search = header.getByRole('button', { name: 'Buscar' });
    expect((await bell.boundingBox())!.x).toBeLessThan((await search.boundingBox())!.x);
  }
  await bell.click();
  const box = (await header.getByRole('region', { name: 'Avisos' }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await expect(header.getByRole('region', { name: 'Avisos' })).toHaveCount(0);
  await bell.click();
  await header.getByRole('link', { name: 'Reparar vallado' }).click();
  await expect(page).toHaveURL(/agenda\?vista=semana&dia=2026-12-01/);
  await expect(bell).toHaveAccessibleName('Avisos, 1 sin leer');
});

test('Avisos separa lo leído y distingue lo de la empresa de lo de Mowapp', async ({ page }) => {
  await page.goto('/avisos');
  const main = page.getByRole('main');
  const [unread, read] = ['Sin leer', 'Leídos'].map((name) => main.getByRole('region', { name }));
  await expect(unread!.getByRole('heading', { level: 3 })).toHaveText([
    'Reparar vallado',
    'Primeros pasos en Mowapp',
  ]);
  await expect(unread!).toContainText('1 de 2 hechos');
  await expect(main.getByRole('list', { name: 'Pasos' }).getByRole('link')).toHaveCount(2);
  await unread!.getByRole('button', { name: 'Marcar como leído' }).first().click();
  await expect(read!).toContainText('Reparar vallado');
  await main.getByRole('button', { name: /^De Mowapp/ }).click();
  await expect(page).toHaveURL(/ver=mowapp/);
  await expect(main).not.toContainText('Reparar vallado');
  await main.getByRole('button', { name: 'Marcar todos como leídos' }).click();
  await expect(unread!).toHaveCount(0);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Avisos, todos leídos' })).toBeVisible();
});
