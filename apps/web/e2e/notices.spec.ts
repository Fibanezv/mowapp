import { expect, test } from '@playwright/test';
import type { NoticeView } from '@mowapp/shared';

/** Respuestas simuladas: lo leído es de cada persona y las pruebas comparten la suya. */
const notice = (more: Partial<NoticeView>): NoticeView => ({
  id: 'system:welcome',
  section: 'mowapp',
  kind: 'welcome',
  title: 'Primeros pasos en Mowapp',
  text: 'Lo básico para empezar.',
  date: '2026-12-01',
  links: [],
  details: [],
  urgent: false,
  read: false,
  state: null,
  steps: [
    { title: 'Dibuja tus parcelas', link: '/campo/parcelas', done: true },
    { title: 'Da acceso a tu equipo', link: '/equipo', done: false },
  ],
  ...more,
});
const LATE = notice({
  id: 'task:1',
  section: 'agenda',
  kind: 'task',
  title: 'Reparar vallado',
  text: 'Tarea atrasada.',
  links: [{ label: 'Ver en la agenda', to: '/agenda?vista=semana&dia=2026-12-01' }],
  urgent: true,
  state: 'pending',
  steps: [],
});
const PLOT = notice({
  id: 'plot:1',
  section: 'campo',
  kind: 'plot',
  title: 'Faltan datos en la parcela Norte',
  text: 'Sin cultivo.',
  links: [{ label: 'Añadir su cultivo', to: '/campo/parcelas?editar=siembra-nueva:1' }],
  state: 'pending',
  steps: [],
});
const DONE = notice({
  id: 'customer:1',
  section: 'ventas',
  kind: 'customer',
  title: 'Falta el contacto de Ana',
  text: 'No tiene teléfono ni correo.',
  links: [{ label: 'Añadir el contacto', to: '/clientes/1' }],
  read: true,
  state: 'done',
  steps: [],
});

test.beforeEach(async ({ page }) => {
  let notices = [LATE, PLOT, notice({}), DONE];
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
  await expect(bell).toHaveAccessibleName('Avisos, 3 sin leer');
  // A la derecha del modo claro u oscuro, también en el móvil.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const theme = header.getByRole('button', { name: /modo|tema/i });
    expect((await bell.boundingBox())!.x).toBeGreaterThan((await theme.boundingBox())!.x);
  }
  await bell.click();
  const menu = header.getByRole('region', { name: 'Avisos' });
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await expect(menu.getByRole('listitem').first()).toContainText('Pendiente');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await bell.click();
  await header.getByRole('link', { name: 'Reparar vallado' }).click();
  await expect(page).toHaveURL(/agenda\?vista=semana&dia=2026-12-01/);
  await expect(bell).toHaveAccessibleName('Avisos, 2 sin leer');
});

test('Avisos los reparte por secciones y se filtran por estado', async ({ page }) => {
  await page.goto('/avisos');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([/Agenda/, /Campo/, /Ventas/, /Mowapp/]);
  const field = main.getByRole('region', { name: 'Campo' });
  await expect(field).toContainText('Pendiente');
  await field.getByRole('button', { name: 'Marcar como leído' }).click();
  await expect(field.getByRole('button', { name: 'Marcar como no leído' })).toBeVisible();
  await expect(main).toContainText('1 de 2 hechos');
  await main.getByRole('button', { name: /^Completados/ }).click();
  await expect(page).toHaveURL(/ver=completados/);
  await expect(main.getByRole('heading', { level: 3 })).toHaveText(['Falta el contacto de Ana']);
  await expect(main.getByRole('region', { name: 'Ventas' })).toContainText('Completado');
  // Lo completado ya no lleva a ningún sitio.
  await expect(main.getByRole('link', { name: 'Añadir el contacto' })).toHaveCount(0);
  await main.getByRole('button', { name: /^Pendientes/ }).click();
  await main.getByLabel('Sección').selectOption({ label: 'Parcelas' });
  await expect(main.getByRole('heading', { level: 3 })).toHaveText([/parcela Norte/]);
});

test('cada página cuenta sus avisos pendientes y su enlace abre el formulario', async ({ page }) => {
  await page.goto('/campo/parcelas');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: '1 aviso pendiente' }).click();
  await expect(page).toHaveURL(/avisos\?ver=pendientes&seccion=parcelas/);
  await main.getByRole('link', { name: 'Añadir su cultivo' }).click();
  await expect(page.getByRole('dialog', { name: 'Añadir cultivo a la parcela' })).toBeVisible();
  await expect(page).toHaveURL(/campo\/parcelas$/);
});
