import { expect, type Page, test } from '@playwright/test';
import type { ActivityView, Page as Paged, PersonView, PlotView, TaskView } from '@mowapp/shared';
import { api, noTiles, signIn } from './people';

const unique = (name: string) => `${name} ${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
const isoDay = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
};
const addTask = async (page: Page, title: string, more: object = {}) => {
  const task = await api<{ id: string }>(page, 'POST', '/tasks', {
    title,
    plotId: '',
    assigneeId: '',
    dueAt: isoDay(0),
    priority: 'normal',
    kind: '',
    repeat: '',
    notes: '',
    ...more,
  });
  return task.id;
};
const box = async (page: Page, name: RegExp | string) =>
  (await page.getByRole('button', { name }).first().boundingBox())!;

test('desde el móvil se termina una tarea y su labor sale en la parcela', async ({ page, browser }) => {
  const title = unique('Abonar los almendros');
  const people = await api<PersonView[]>(page, 'GET', '/people');
  const plots = await api<PlotView[]>(page, 'GET', '/plots');
  const plotId = plots.find((p) => p.name === 'Los Almendros')!.id;
  const assigneeId = people.find((p) => p.name === 'Nuria Pons')!.id;
  const id = await addTask(page, title, { plotId, assigneeId, kind: 'insumo' });

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const phone = await context.newPage();
  await signIn(phone, 'campo');
  await phone.getByRole('link', { name: 'Agenda', exact: true }).click();
  const task = phone.getByRole('region', { name: 'Hoy', exact: true }).getByRole('checkbox', { name: title });
  await task.click();
  const dialog = phone.getByRole('dialog');
  await expect(dialog.getByLabel('Parcela')).toHaveValue(plotId);
  // Cancelar no termina la tarea.
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(task).toHaveAttribute('aria-checked', 'false');
  await task.click();
  await dialog.getByLabel('Horas').fill('1,5');
  await dialog.getByLabel('Cantidad').fill('120');
  await dialog.getByLabel('Unidad').fill('kg');
  await dialog.getByRole('button', { name: 'Terminar y guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(task).toHaveAttribute('aria-checked', 'true');

  await phone.getByRole('link', { name: 'Campo', exact: true }).click();
  await phone
    .getByRole('link', { name: /Parcelas/ })
    .first()
    .click();
  await phone
    .getByRole('link', { name: /^Los Almendros/ })
    .first()
    .click();
  const sheet = phone.getByRole('region', { name: 'Ficha de Los Almendros' });
  await expect(sheet.getByRole('listitem').filter({ hasText: title })).toContainText('120 kg');
  await context.close();

  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(title)}`);
  expect(found.items.map((a) => a.minutes)).toEqual([90]);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);
  await api(page, 'DELETE', `/tasks/${id}`);
});

test('una parcela se dibuja, se corrige y se elimina', async ({ page }) => {
  await noTiles(page);
  const name = unique('Parcela de prueba');
  await page.goto('/campo/parcelas');
  await page.getByRole('link', { name: 'Nueva parcela' }).click();
  await page.getByLabel('Nombre').fill(name);
  const map = page.locator('mw-plot-map');
  await expect(map.getByRole('button', { name: 'Punto en el centro' })).toBeEnabled();
  const area = (await map.locator('svg').first().boundingBox())!;
  const at = (x: number, y: number) => [area.x + area.width * x, area.y + area.height * y] as const;
  for (const [x, y] of [
    [0.3, 0.3],
    [0.6, 0.3],
    [0.6, 0.6],
    [0.3, 0.6],
  ] as const)
    await page.mouse.click(...at(x, y));
  await expect(map.getByRole('button', { name: /^Punto \d/ })).toHaveCount(4);
  await map.getByRole('button', { name: 'Cerrar contorno' }).click();
  const size = map.locator('p').first();
  await expect(size).toContainText('ha');
  const before = await size.textContent();

  const corner = await box(page, 'Punto 3 de 4');
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(...at(0.75, 0.75), { steps: 4 });
  await page.mouse.up();
  await expect(size).not.toHaveText(before!);
  await map.getByRole('button', { name: 'Deshacer' }).click();
  await expect(size).toHaveText(before!);

  // Salir con cambios pregunta antes.
  await page.getByRole('link', { name: 'Agenda' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(/parcelas\/nueva/);
  await page.getByRole('button', { name: 'Guardar parcela' }).click();

  const sheet = page.getByRole('region', { name: `Ficha de ${name}` });
  await expect(sheet).toContainText(before!.trim());
  await sheet.getByRole('link', { name: 'Editar parcela' }).click();
  await page.getByRole('button', { name: 'Punto 1 de 4' }).focus();
  await page.keyboard.press('Delete');
  await expect(map.getByRole('button', { name: /^Punto \d/ })).toHaveCount(3);
  await page.getByLabel('Superficie').fill('1,25');
  await page.getByRole('button', { name: 'Guardar parcela' }).click();
  await expect(sheet).toContainText('1,25 ha');

  await sheet.getByRole('button', { name: 'Archivar' }).click();
  await expect(sheet).toHaveCount(0);
  const list = page.getByRole('list', { name: 'Lista de parcelas' });
  await page.goto('/campo/parcelas/detalle');
  await page.getByRole('link', { name: /^Archivadas/ }).click();
  await page.getByRole('button', { name: `Recuperar ${name}` }).click();
  await page.getByRole('link', { name: 'Volver a las parcelas' }).click();
  await list.getByRole('link', { name, exact: true }).click();
  await sheet.getByRole('button', { name: 'Datos', exact: true }).click();
  await sheet.getByRole('button', { name: 'Eliminar parcela' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(sheet).toHaveCount(0);
  await page.goto('/campo/parcelas/detalle');
  await expect(list).toContainText('El Llano');
  await expect(list).not.toContainText(name);
});

test('cultivo, campaña y siembra de principio a fin', async ({ page }) => {
  const [crop, campaign] = [unique('Garbanzo'), unique('Campaña')];
  const dialog = page.getByRole('dialog');
  await page.goto('/campo/cultivos');
  await page.getByRole('button', { name: 'Nuevo cultivo' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Nombre')).toBeFocused();
  await dialog.getByLabel('Nombre').fill(crop);
  await dialog.getByLabel('Variedades').fill('Pedrosillano\nLechoso');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  // Sin plantar todavía, hay un aviso con su nombre.
  await page.goto('/avisos?seccion=cultivos');
  await expect(page.getByRole('heading', { name: `${crop} no está en ninguna parcela` })).toBeVisible();
  await page.goto('/campo/cultivos/detalle');
  await expect(page.getByRole('listitem').filter({ hasText: crop })).toContainText('Pedrosillano, Lechoso');

  await page.getByRole('link', { name: 'Campañas' }).click();
  await page.getByRole('button', { name: 'Nueva campaña' }).click();
  await dialog.getByLabel('Nombre').fill(campaign);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);

  const sheet = page.getByRole('region', { name: 'Ficha de La Hoya' });
  const openCrops = async () => {
    await page.getByRole('link', { name: 'Parcelas' }).click();
    await page
      .getByRole('link', { name: /^La Hoya/ })
      .first()
      .click();
    await sheet.getByRole('link', { name: 'Cultivos' }).click();
  };
  await openCrops();
  await sheet.getByRole('button', { name: 'Añadir cultivo' }).click();
  await dialog.getByLabel('Cultivo', { exact: true }).selectOption({ label: crop });
  await dialog.getByLabel('Variedad').fill('Lechoso');
  await dialog.getByLabel('Estado').selectOption({ label: 'Previsto' });
  await dialog.getByLabel('Campaña').selectOption({ label: campaign });
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(sheet.getByRole('listitem').filter({ hasText: crop })).toContainText(campaign);

  // Con la campaña cerrada, su siembra ya no se puede cambiar.
  await page.goto('/campo/campanas/detalle');
  await page.getByRole('button', { name: `Cerrar ${campaign}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cerrar campaña' }).click();
  await expect(page.getByRole('button', { name: `Reabrir ${campaign}` })).toBeVisible();
  await openCrops();
  await expect(sheet.getByRole('listitem').filter({ hasText: crop })).toBeVisible();
  await expect(sheet.getByRole('button', { name: `Editar ${crop}` })).toHaveCount(0);
  await page.goto('/campo/campanas/detalle');
  await page.getByRole('button', { name: `Reabrir ${campaign}` }).click();
  await expect(page.getByRole('button', { name: `Cerrar ${campaign}` })).toBeVisible();

  const remove = async () => {
    await dialog.getByRole('button', { name: 'Eliminar' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(dialog).toHaveCount(0);
  };
  await openCrops();
  await sheet.getByRole('button', { name: `Editar ${crop}` }).click();
  await remove();
  await page.goto('/campo/campanas/detalle');
  await page.getByRole('button', { name: `Editar ${campaign}` }).click();
  await remove();
  await page.goto('/campo/cultivos/detalle');
  await page.getByRole('button', { name: `Editar ${crop}` }).click();
  await remove();
  await expect(page.getByText(crop, { exact: true })).toHaveCount(0);
});

test('en la agenda una tarea se cambia de día arrastrándola', async ({ page }) => {
  const title = unique('Revisar bomba');
  // Una semana lejana, para no depender del día en que se ejecuta la prueba.
  const id = await addTask(page, title, { dueAt: '2031-03-04' });
  await page.goto('/agenda?vista=semana&dia=2031-03-04');
  // Lo de hoy, al cargar, baja la semana: se mide cuando ya está todo.
  await page.waitForLoadState('networkidle');
  const item = await box(page, title);
  const target = (await page.locator('ol > li').nth(4).boundingBox())!;
  await page.mouse.move(item.x + 20, item.y + 10);
  await page.mouse.down();
  await page.mouse.move(item.x + 40, item.y + 20, { steps: 3 });
  await page.mouse.move(target.x + target.width / 2, target.y + 120, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('ol > li').nth(4)).toContainText(title);
  await expect(page.getByRole('status')).toContainText('viernes, 7 de marzo');
  const saved = await api<Paged<TaskView>>(page, 'GET', '/tasks?from=2031-03-07&to=2031-03-07');
  expect(saved.items.map((t) => t.title)).toContain(title);
  await api(page, 'DELETE', `/tasks/${id}`);
});

test('una labor se anota, se corrige y se elimina desde la lista', async ({ page }) => {
  const notes = unique('Pase de cultivador');
  const dialog = page.getByRole('dialog');
  await page.goto('/campo/labores/detalle');
  await page.getByRole('button', { name: 'Anotar labor' }).click();
  await dialog.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await dialog.getByLabel('Horas').fill('2');
  await dialog.getByLabel('Personas').fill('3');
  await dialog.getByLabel('Notas').fill(notes);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('searchbox').fill(notes);
  const row = page.locator('tbody tr').filter({ hasText: notes });
  await expect(row).toContainText('6 h');
  await expect(row).toContainText('Trigo blando');
  await row.getByRole('button').click();
  await dialog.getByLabel('Tipo').selectOption({ label: 'Riego' });
  await dialog.getByLabel('Agua (m³)').fill('12,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(row).toContainText('Riego');
  await row.getByRole('button').click();
  await expect(dialog.getByLabel('Agua (m³)')).toHaveValue('12,5');
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(row).toHaveCount(0);
});

test('quien solo consulta no puede cambiar nada del campo', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signIn(page, 'consulta');
  await page.goto('/campo/parcelas/detalle');
  await page.getByRole('list', { name: 'Lista de parcelas' }).getByRole('link').first().click();
  await expect(page.getByRole('heading', { name: 'Últimas labores' })).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('button', { name: /Añadir|Anotar|Archivar|Editar/ }),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Nueva parcela' })).toHaveCount(0);
  const url = page.url();
  await page.goto(`${url}/editar`);
  await expect(page).toHaveURL(/:4200\/$/);
  await page.goto('/campo/parcelas/nueva');
  await expect(page).toHaveURL(/:4200\/$/);
  await page.goto('/agenda');
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nueva tarea/ })).toHaveCount(0);
  await context.close();
});
