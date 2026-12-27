import { expect, type Page, test } from '@playwright/test';
import type { ActivityView, Page as Paged, PlotView, TaskView } from '@mowapp/shared';
import { api, noTiles } from './people';

/** La agenda sin el bloque «Hoy», que repite algunas de sus tareas. */
const allTasks = (page: Page) => page.getByRole('region', { name: 'Todas las tareas' });

test('el panel resume cada finca y desde él se entra en la finca y en la parcela', async ({ page }) => {
  await page.goto('/');
  const farm = page.getByRole('region', { name: 'Las Vegas', exact: true });
  // Otra prueba puede tener a la vez una parcela sin finca, que lleva su tarjeta.
  await expect(page.locator('mw-farm-card').nth(1)).toBeVisible();
  // Cada una con su tiempo, aunque estén cerca.
  const both = page.getByRole('region', { name: /^(El Quejigar|Las Vegas)$/ });
  await expect(both.locator('mw-weather')).toHaveCount(2);
  const overview = page.getByRole('region', { name: 'Lo importante' });
  await expect(overview.getByRole('link')).toHaveCount(4);
  await expect(overview.getByRole('link', { name: /Por entregar/ })).toContainText(/\d+ ?pedidos?/);
  await expect(overview.getByRole('link', { name: /Ventas del mes/ })).toContainText('€');
  await expect(farm).toContainText(/\d+ tareas? pendientes?|Sin tareas pendientes/);
  await expect(farm).toContainText(/Cosecha, \d+ cultivos\s*Cosecha\s*[\d.]+\s*kg/);
  await expect(farm).toContainText(/Trabajo\s*[\d.]+\s*h/);
  await expect(farm).toContainText(/Riego\s*[\d.]+\s*m³/);
  await expect(farm).toContainText(/Ventas\s*[\d.]+\s*€/);
  // Los gráficos y los filtros están dentro de cada finca.
  await expect(page.locator('main mw-bars, main select')).toHaveCount(0);
  const plots = page.getByRole('group', { name: /^Plano de parcelas/ }).getByRole('link');
  // Las dibujadas: en la base local puede haber más que las de ejemplo.
  const listed = await api<PlotView[]>(page, 'GET', '/plots');
  await expect(plots).toHaveCount(listed.filter((p) => p.ring.length).length);

  await farm.getByRole('link', { name: 'Las Vegas', exact: true }).click();
  await expect(page).toHaveURL(/campo\/fincas\/[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Las Vegas');
  await expect(page.getByRole('link', { name: /^Carrascal Alto/ })).toHaveCount(0);
  const metrics = page.getByRole('region', { name: 'Actividad y resultados' });
  const hours = metrics.locator('li').filter({ hasText: 'Trabajo' }).locator('.figure');
  const all = await hours.textContent();
  await metrics.getByLabel('Fechas').selectOption({ label: 'Otras fechas' });
  await metrics.getByLabel('Desde').fill('2026-01-01');
  await metrics.getByLabel('Hasta').fill('2026-02-28');
  await expect(hours).not.toHaveText(all!);
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Con el teclado, del plano del panel a la ficha de la parcela.
  await page.goto('/');
  await page.getByRole('link', { name: /^Carrascal Alto/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Ficha de Carrascal Alto' })).toBeVisible();
  await expect(page).toHaveURL(/campo\/parcelas\/[\w-]{36}$/);
});

test('el calendario del panel enseña las tareas de cada día y añade otras', async ({ page }) => {
  const title = `Desde el panel ${Date.now()}`;
  await page.goto('/');
  const calendar = page.locator('mw-task-calendar');
  const month = calendar.getByRole('heading', { level: 2 });
  const now = await month.textContent();
  await calendar.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(month).not.toHaveText(now!);
  await calendar.getByRole('button', { name: /, 14 de/ }).click();
  await calendar.getByRole('button', { name: 'Añadir tarea' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Qué hay que hacer').fill(title);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  const task = calendar.getByRole('checkbox', { name: title });
  await expect(task).toBeVisible();
  await expect(calendar.getByRole('button', { name: /, 14 de.*, \d+ tareas? pendientes?$/ })).toBeVisible();
  await calendar.getByRole('button', { name: 'Hoy', exact: true }).click();
  await expect(month).toHaveText(now!);
  await expect(task).toHaveCount(0);
  const { items } = await api<Paged<TaskView>>(page, 'GET', '/tasks?pageSize=500');
  await api(page, 'DELETE', `/tasks/${items.find((t) => t.title === title)!.id}`);
});

test('los resúmenes de labores y ventas llevan a su detalle', async ({ page }) => {
  await page.goto('/campo/labores');
  const main = page.getByRole('main');
  await expect(main.getByRole('navigation', { name: 'Labores' }).getByRole('link')).toHaveText([
    'Resumen',
    'Detalle',
  ]);
  // Todos los tipos, no solo las horas y el riego.
  await expect(main.getByRole('navigation', { name: 'Tipos de labor' }).getByRole('link')).toHaveCount(5);
  const calendar = main.getByRole('region', { name: 'Labores por mes' });
  await expect(calendar.getByRole('rowheader')).toHaveCount(5);
  await page.getByRole('combobox', { name: 'Finca' }).selectOption({ label: 'Las Vegas' });
  await expect(page).toHaveURL(/farmId=/);
  await page.getByRole('link', { name: 'Agua de riego' }).click();
  await expect(page).toHaveURL(/labores\/detalle\?.*kind=riego/);
  await expect(page).toHaveURL(/farmId=/);
  await page.goto('/');
  await page
    .getByRole('region', { name: 'El Quejigar', exact: true })
    .getByRole('link', { name: /€/ })
    .click();
  await expect(page).toHaveURL(/ventas$/);
  await expect(page.locator('mw-tile').filter({ hasText: 'Por finca' })).toContainText('Sin finca');
});

test('el menú agrupa las páginas por secciones', async ({ page }) => {
  await page.goto('/campo');
  const menu = page.getByRole('navigation', { name: 'Principal' });
  await expect(menu.locator('a')).toHaveText([
    'Dashboard',
    'Agenda',
    'Campo',
    'Fincas',
    'Parcelas',
    'Cultivos',
    'Campañas',
    'Cosechas',
    'Labores',
    'Almacén',
    'Productos',
    'Lotes',
    'Materiales',
    'Empresa',
    'Costes',
    'Proveedores',
    'Ventas',
    'Clientes',
    'Equipo',
  ]);
  const current = menu.locator('[aria-current=page]');
  await expect(current).toHaveText('Campo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Campo');
  await menu.getByRole('link', { name: 'Parcelas' }).click();
  await expect(current).toHaveText('Parcelas');
  await menu.getByRole('link', { name: 'Labores' }).click();
  await expect(current).toHaveText('Labores');
  await page.goto('/almacen/lotes');
  await expect(current).toHaveText('Lotes');
  await page.goto('/almacen/movimientos');
  await expect(current).toHaveText('Almacén');
});

test('Campo tiene su resumen y una pestaña con todo el detalle', async ({ page }) => {
  await page.goto('/campo');
  const main = page.getByRole('main');
  const tabs = main.getByRole('navigation', { name: 'Campo', exact: true }).getByRole('link');
  await expect(tabs).toHaveText(['Resumen', 'Detalle']);
  const accesses = main.getByRole('navigation', { name: 'Páginas de Campo' }).getByRole('link');
  await expect(accesses).toHaveCount(6);
  await expect(accesses.first()).toContainText('Fincas');
  const tile = (title: string) => page.locator('mw-tile').filter({ hasText: title });
  await expect(tile('Superficie por cultivo')).toContainText('Trigo blando');
  await expect(tile('Superficie por finca')).toContainText('Las Vegas');
  // Las cuatro tarjetas, y los filtros que las cambian todas.
  const metrics = page.getByRole('region', { name: 'Actividad y resultados' });
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText([
    'Cosecha',
    'Trabajo',
    'Riego',
    'Resultado',
  ]);
  const money = metrics.locator('ul > li.panel').last();
  await expect(money).toContainText(/Cobrado\s*[\d.]+\s*€\s*Pendiente\s*[\d.]+\s*€\s*Costes\s*[\d.]+\s*€/);
  await expect(money.locator('dl')).toContainText('Las Vegas');
  const all = await money.textContent();
  await metrics.getByLabel('Finca').selectOption({ label: 'Las Vegas' });
  await expect(page).toHaveURL(/farmId=/);
  await expect(money.locator('dl')).toContainText(/El Llano|Huerto de Casa|La Hoya|Lavandar/);
  await expect(money).not.toHaveText(all!);
  await metrics.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await expect(money.locator('dl')).toHaveCount(0);
  await metrics.getByLabel('Fechas').selectOption({ label: 'Otras fechas' });
  await metrics.getByLabel('Desde').fill('2026-01-01');
  await metrics.getByLabel('Hasta').fill('2026-02-28');
  await expect(metrics).toContainText('El Llano, del 1 ene 2026 al 28 feb 2026');

  await tabs.filter({ hasText: 'Detalle' }).click();
  await expect(page).toHaveURL(/campo\/detalle$/);
  await expect(page.getByRole('table', { name: 'Cultivos', exact: true })).toContainText('Lavandín');
  await expect(page.getByRole('table', { name: 'Campañas', exact: true })).toContainText('Abierta');
  const plots = page.getByRole('table', { name: 'Parcelas de Las Vegas' });
  await expect(plots.getByRole('row', { name: /El Llano/ })).toContainText('Trigo blando');
  await plots.getByRole('button', { name: /^El Llano/ }).click();
  await expect(page.getByRole('region', { name: 'Ficha de El Llano' })).toBeVisible();
});

test('Fincas compara las fincas y detalla cada una', async ({ page }) => {
  await page.goto('/campo/fincas');
  const tabs = page.getByRole('main').getByRole('navigation', { name: 'Fincas', exact: true });
  await expect(tabs.getByRole('link')).toHaveText(['Resumen', 'Fincas', 'Detalle']);
  const metrics = page.getByRole('region', { name: 'Actividad y resultados' });
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText([
    'Cosecha',
    'Trabajo',
    'Riego',
    'Resultado',
  ]);
  await expect(metrics.getByLabel('Parcela')).toHaveCount(0);
  // La cosecha se reparte por cultivo; lo demás, por finca.
  await expect(metrics.locator('dl').first()).toContainText('Viña');
  await expect(metrics.locator('dl').nth(1)).toContainText('El Quejigar');
  await expect(page.locator('mw-tile').filter({ hasText: 'Cultivos de cada finca' })).toContainText(
    'Lavandín',
  );

  await tabs.getByRole('link', { name: 'Detalle' }).click();
  const farm = page.getByRole('region', { name: 'Las Vegas', exact: true });
  await expect(farm).toContainText('Trigo blando');
  await expect(farm).toContainText(/Ventas\s*[\d.]+\s*€/);
  await expect(farm.getByRole('button', { name: 'Archivar Las Vegas' })).toBeVisible();
  // El botón de lo archivado solo sale si hay algo.
  const some = await api<unknown[]>(page, 'GET', '/farms?archived=true');
  await expect(page.getByRole('link', { name: /^Archivadas/ })).toHaveCount(some.length ? 1 : 0);
  await farm.getByRole('link', { name: 'Ver sus parcelas' }).click();
  await expect(page).toHaveURL(/campo\/fincas\/[\w-]+\/parcelas$/);
});

test('la ficha de una finca reúne lo suyo y deja editarlo', async ({ page }) => {
  await page.goto('/campo/fincas/lista');
  await page
    .getByRole('list', { name: 'Tus fincas' })
    .getByRole('link', { name: /Las Vegas/ })
    .click();
  await expect(page).toHaveURL(/campo\/fincas\/[\w-]{36}$/);
  const id = page.url().split('/').pop()!;
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Las Vegas');
  const tabs = main.getByRole('navigation', { name: 'Ficha de la finca' }).getByRole('link');
  await expect(tabs).toHaveText([
    'Resumen',
    'Parcelas',
    'Cultivos',
    'Tareas',
    'Labores',
    'Cosechas',
    'Resultado',
  ]);
  const go = (name: string) => tabs.filter({ hasText: name }).click();
  const metrics = main.getByRole('region', { name: 'Actividad y resultados' });
  await expect(metrics.getByLabel('Finca')).toHaveCount(0);
  await metrics.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await expect(metrics).toContainText('El Llano, del');

  // Editar la finca: sus notas salen en el resumen.
  const notes = `Notas de prueba ${Date.now()}`;
  type Farm = { id: string; name: string; location: string | null; notes: string | null };
  const before = (await api<Farm[]>(page, 'GET', '/farms')).find((f) => f.id === id)!;
  const dialog = page.getByRole('dialog');
  try {
    await main.getByRole('button', { name: 'Editar finca' }).click();
    await dialog.getByLabel('Notas').fill(notes);
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(main.getByRole('region', { name: 'Datos de la finca' })).toContainText(notes);
  } finally {
    const { name, location } = before;
    await api(page, 'PATCH', `/farms/${id}`, { name, location: location ?? '', notes: before.notes ?? '' });
  }

  await go('Parcelas');
  const plots = main.getByRole('list', { name: 'Parcelas', exact: true });
  await expect(plots).toContainText('El Llano');
  await expect(plots).not.toContainText('Carrascal Alto');
  await plots.getByRole('link', { name: 'Editar El Llano' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar parcela');
  await page.getByRole('link', { name: 'Volver a la finca' }).click();
  await expect(page).toHaveURL(new RegExp(`${id}/parcelas$`));

  await go('Cultivos');
  await main.getByRole('button', { name: 'Añadir cultivo a El Llano' }).click();
  await expect(dialog).toContainText('Añadir cultivo a la parcela');
  await page.keyboard.press('Escape');

  // Una labor anotada en la ficha sale en su lista, con la parcela ya elegida.
  await go('Labores');
  const text = `Desde la finca ${Date.now()}`;
  await main.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await expect(page).toHaveURL(/plotId=/);
  await main.getByRole('button', { name: 'Anotar labor' }).click();
  await dialog.getByLabel('Horas').fill('1');
  await dialog.getByLabel('Notas').fill(text);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  const row = main.locator('tbody tr').filter({ hasText: text });
  await expect(row).toContainText('El Llano');
  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(text)}`);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);

  await go('Tareas');
  await expect(main.getByRole('button', { name: 'Nueva tarea' })).toBeVisible();
  await go('Cosechas');
  await expect(main.locator('tbody tr').first()).toBeVisible();
  await go('Resultado');
  const account = main.getByRole('region', { name: 'Resultado', exact: true });
  for (const line of ['Ventas', 'Cobrado', 'Pendiente de cobro', 'Costes', 'Mano de obra', 'Material usado'])
    await expect(account.getByRole('term').filter({ hasText: line })).toBeVisible();
  await expect(main.getByRole('table', { name: 'Resultado por parcela' })).toContainText('El Llano');
  await expect(main.getByRole('button', { name: 'Anotar gasto' })).toBeVisible();

  // En el móvil no se sale nada por los lados.
  await page.setViewportSize({ width: 360, height: 780 });
  for (const tab of ['', '/parcelas', '/cultivos', '/tareas', '/labores', '/cosechas', '/resultado']) {
    await page.goto(`/campo/fincas/${id}${tab}`);
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Las Vegas');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  }
  await expect(tabs.filter({ hasText: 'Resultado' })).toBeInViewport({ ratio: 0.95 });
  await page.goto('/campo/fincas/no-existe');
  await expect(main).toContainText('Esta finca no existe');
});

test('las cosechas tienen su sección, con resumen y lista', async ({ page }) => {
  // La dirección antigua conserva los filtros.
  await page.goto('/labores/cosechas?from=2026-01-01&to=2026-12-31');
  await expect(page).toHaveURL(/campo\/cosechas\?from=2026-01-01&to=2026-12-31$/);
  const tabs = page.getByRole('navigation', { name: 'Cosechas' }).getByRole('link');
  await expect(tabs).toHaveText(['Resumen', 'Cosechas', 'Detalle']);
  const plots = page.locator('mw-tile').filter({ hasText: 'Por parcela' });
  await expect(plots).toContainText(/El Llano\s*[\d.]+ kg\/ha\s*[\d.]+ kg/);
  await plots.getByRole('link', { name: 'El Llano' }).click();
  await expect(page).toHaveURL(/cosechas\/detalle\?.*plotId=/);
  await expect(page.locator('tbody tr').first()).toContainText('El Llano');
  await expect(page.locator('tbody tr').filter({ hasNotText: 'El Llano' })).toHaveCount(0);
});

test('lo que se guarda mientras una lista carga también aparece', async ({ page }) => {
  const notes = `Guardada a la vez ${Date.now()}`;
  let release = () => {};
  const saved = new Promise<void>((done) => (release = done));
  let first = true;
  // La primera respuesta sale del servidor antes de guardar y llega después.
  await page.route(/\/api\/v1\/activities(\?|$)/, async (r) => {
    if (!first || r.request().method() !== 'GET') return r.continue();
    first = false;
    const response = await r.fetch();
    await saved;
    await r.fulfill({ response });
  });
  await page.goto('/campo/labores/detalle');
  await page.getByRole('button', { name: 'Anotar labor' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Parcela').selectOption({ label: 'El Llano' });
  await dialog.getByLabel('Horas').fill('1');
  await dialog.getByLabel('Notas').fill(notes);
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  release();
  const row = page.locator('tbody tr').filter({ hasText: notes });
  await expect(row).toBeVisible();
  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(notes)}`);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);
});

test('la cabecera cambia el modo y da acceso a la cuenta', async ({ page }) => {
  await page.goto('/almacen');
  const header = page.getByRole('banner');
  await header.getByRole('button', { name: 'Cambiar a modo oscuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await header.getByRole('button', { name: /^Cuenta de/ }).click();
  await expect(header.getByText('propietaria@ejemplo.test')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(header.getByRole('link', { name: 'Mi cuenta' })).toHaveCount(0);
  await header.getByRole('button', { name: /^Cuenta de/ }).click();
  await header.getByRole('link', { name: 'Mi cuenta' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mi cuenta');
  await header.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused();
});

test('Parcelas tiene su resumen, su detalle y una ficha por parcela', async ({ page }) => {
  await page.goto('/campo/parcelas');
  const main = page.getByRole('main');
  const tabs = main.getByRole('navigation', { name: 'Parcelas', exact: true }).getByRole('link');
  await expect(tabs).toHaveText(['Resumen', 'Parcelas', 'Detalle']);
  // Con dos fincas, las tarjetas se reparten por parcelas.
  const metrics = main.getByRole('region', { name: 'Actividad y resultados' });
  await expect(metrics.locator('dl').nth(1)).not.toContainText('Las Vegas');
  await expect(main.locator('mw-tile').filter({ hasText: 'Superficie por parcela' })).toContainText(
    'El Llano',
  );

  await tabs.filter({ hasText: 'Detalle' }).click();
  const list = main.getByRole('list', { name: 'Lista de parcelas' });
  await expect(list).toContainText('Carrascal Alto');
  await main.getByLabel('Finca').selectOption({ label: 'Las Vegas' });
  await expect(list).not.toContainText('Carrascal Alto');
  await expect(list.locator('> li').filter({ hasText: 'El Llano' })).toContainText(/Cosecha\s*[\d.]+ kg/);
  await list.getByRole('link', { name: 'Huerto de Casa', exact: true }).click();

  await expect(page).toHaveURL(/campo\/parcelas\/[\w-]{36}$/);
  const id = page.url().split('/').pop()!;
  const sheet = main.getByRole('region', { name: 'Ficha de Huerto de Casa' });
  expect(await sheet.locator('mw-plot-plan path').count()).toBeGreaterThan(8);
  const data = sheet.getByRole('region', { name: 'Datos de la parcela' });
  await expect(data).toContainText('Hortícolas');
  await expect(data).toContainText('Goteo');
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText([
    'Cosecha',
    'Trabajo',
    'Riego',
    'Resultado',
  ]);
  await expect(metrics).toContainText('Huerto de Casa, del');
  await metrics.getByRole('link', { name: 'Resultado' }).click();
  await expect(page).toHaveURL(new RegExp(`${id}/resultado`));
  await expect(sheet.getByRole('region', { name: 'Resultado', exact: true })).toContainText('Mano de obra');
  await expect(sheet.getByRole('combobox', { name: 'Parcela' })).toHaveCount(0);

  const pages = sheet.getByRole('navigation', { name: 'Ficha de la parcela' }).getByRole('link');
  await expect(pages).toHaveText(['Resumen', 'Cultivos', 'Tareas', 'Labores', 'Cosechas', 'Resultado']);
  await pages.filter({ hasText: 'Labores' }).click();
  await expect(sheet.locator('tbody tr').first()).toContainText('Huerto de Casa');
  await expect(sheet.locator('tbody tr').filter({ hasNotText: 'Huerto de Casa' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Anotar labor' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Parcela').locator('option:checked')).toHaveText('Huerto de Casa');
  await page.keyboard.press('Escape');
  await sheet.getByRole('link', { name: 'Editar parcela' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Editar parcela');
  await page.getByRole('link', { name: 'Volver a la parcela' }).click();
  await sheet.getByRole('link', { name: 'Las Vegas' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Las Vegas');

  await page.setViewportSize({ width: 360, height: 780 });
  for (const tab of ['', '/cultivos', '/tareas', '/labores', '/cosechas', '/resultado']) {
    await page.goto(`/campo/parcelas/${id}${tab}`);
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Huerto de Casa');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  }
  await page.goto('/campo/parcelas/no-existe');
  await expect(main).toContainText('Esta parcela no existe');
});

test('las fichas de finca y parcela pasan del tiempo a los datos', async ({ page }) => {
  // Sin depender del servicio de fuera.
  const date = (n: number) => new Date(Date.UTC(2026, 11, 26 + n)).toISOString().slice(0, 10);
  await page.route('**/api/v1/weather/*', (r) =>
    r.fulfill({
      json: {
        windKmh: 8,
        gustKmh: 20,
        windDirection: 270,
        plotId: '',
        temperature: 9,
        feelsLike: 7,
        humidity: 60,
        soilTemperature: 8,
        sky: 'clear',
        cloudCover: 0,
        isDay: true,
        sunrise: `${date(0)}T08:20`,
        sunset: `${date(0)}T17:40`,
        days: Array.from({ length: 10 }, (_, i) => ({
          rainMm: 0,
          rainChance: 10,
          date: date(i),
          sky: 'clear',
          min: i === 2 ? -3 : 4,
          max: 15,
          gustMax: i === 3 ? 70 : 20,
        })),
        pastRainMm: 12.5,
        fetchedAt: new Date().toISOString(),
        stale: false,
      },
    }),
  );
  const main = page.getByRole('main');
  const card = main.getByRole('region', { name: /^Datos de la/ });
  for (const [list, section, name] of [
    ['farms', 'fincas', 'El Quejigar'],
    ['plots', 'parcelas', 'La Hoya'],
  ]) {
    const all = await api<{ id: string; name: string }[]>(page, 'GET', `/${list}`);
    await page.goto(`/campo/${section}/${all.find((r) => r.name === name)!.id}`);
    const rows = card.getByRole('table', { name: 'Previsión por días' }).locator('tbody tr');
    await expect(rows).toHaveCount(10);
    await expect(rows.nth(9)).toBeInViewport();
    await expect(rows.filter({ hasText: 'Helada' })).toContainText('Lun 28', { ignoreCase: true });
    await expect(rows.filter({ hasText: 'Viento fuerte' })).toContainText('70 km/h');
    await expect(card).toContainText('8 km/h O');
    await expect(card).toContainText('12,5 mm');
    await card.getByRole('button', { name: 'Datos' }).click();
    await expect(card.getByText('Última labor')).toBeInViewport();
    // Lo que no se ve tampoco se alcanza con el teclado.
    await expect(card.locator('mw-forecast')).toHaveAttribute('inert');
    await card.getByRole('button', { name: 'Tiempo' }).click();
    await expect(card.locator('mw-forecast')).not.toHaveAttribute('inert');
  }
});

test('Campañas tiene su resumen, su detalle y una ficha por campaña', async ({ page }) => {
  type Row = { id: string; name: string; closed: boolean; startDate: string; endDate: string };
  await page.goto('/campo/campanas');
  const main = page.getByRole('main');
  const all = await api<Row[]>(page, 'GET', '/campaigns');
  const [open, closed] = [false, true].map((c) => all.find((r) => r.closed === c && r.startDate)!);
  const tabs = main.getByRole('navigation', { name: 'Campañas', exact: true }).getByRole('link');
  await expect(tabs).toHaveText(['Resumen', 'Campañas', 'Detalle']);
  await expect(main.getByRole('region', { name: 'Campaña actual' })).toContainText('Trigo blando');
  // Las campañas van superpuestas: se elige qué comparar, cómo y cuáles.
  await expect(main.getByRole('region', { name: 'Actividad y resultados' })).toHaveCount(0);
  const compare = main.getByRole('region', { name: 'Comparación entre campañas' });
  const legend = compare.getByRole('list', { name: 'Campañas' });
  await expect(legend).toContainText(/\d kg/);
  await compare.getByRole('button', { name: /^Trabajo/ }).click();
  await expect(legend).toContainText(/\d h/);
  const months = compare.locator('mw-group-bars li .sr-only');
  await expect(months.first()).toContainText(/2026\/27: .* h/);
  await legend.getByRole('button').first().click();
  await expect(legend.getByRole('button').first()).toHaveAttribute('aria-pressed', 'false');
  // Con un cultivo elegido, la cosecha se reparte por parcelas.
  await expect(main.getByRole('region', { name: 'Cosecha por cultivo' })).toContainText('Viña');
  await main.getByRole('combobox', { name: 'Cultivo' }).selectOption({ label: 'Viña' });
  await expect(main.getByRole('region', { name: 'Cosecha por parcela' })).toContainText('Viña Vieja');
  await expect(main.getByRole('region', { name: 'Calendario de cosecha' })).toContainText(/sep [\d.]+ kg/);

  await tabs.filter({ hasText: 'Detalle' }).click();
  const card = main.getByRole('list', { name: 'Lista de campañas' }).locator('> li');
  await expect(card.filter({ hasText: closed!.name })).toContainText('Cerrada');
  await expect(card.filter({ hasText: open!.name })).toContainText(/Cosecha\s*[\d.]+ kg/);
  await main.getByRole('link', { name: open!.name }).click();

  await expect(page).toHaveURL(new RegExp(`campo/campanas/${open!.id}$`));
  const sheet = main.getByRole('region', { name: `Ficha de ${open!.name}` });
  await expect(sheet.getByRole('region', { name: 'Lo sembrado' }).getByRole('link')).not.toHaveCount(0);
  const pages = sheet.getByRole('navigation', { name: 'Ficha de la campaña' }).getByRole('link');
  await expect(pages).toHaveText(['Resumen', 'Cultivos', 'Labores', 'Cosechas', 'Resultado']);
  await pages.filter({ hasText: 'Cultivos' }).click();
  await sheet.getByRole('button', { name: 'Añadir cultivo' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Campaña').locator('option:checked')).toHaveText(open!.name);
  await page.keyboard.press('Escape');

  // Solo lo hecho entre sus fechas, y se puede elegir la parcela.
  await pages.filter({ hasText: 'Labores' }).click();
  await expect(sheet.locator('tbody tr').first()).toBeVisible();
  await sheet.getByLabel('Parcela').selectOption({ label: 'La Umbría' });
  await expect(sheet.locator('tbody tr').filter({ hasNotText: 'La Umbría' })).toHaveCount(0);
  await expect(sheet.getByRole('link', { name: 'Buscar por texto, tipo o fecha' })).toHaveAttribute(
    'href',
    new RegExp(`from=${open!.startDate}.*to=${open!.endDate}`),
  );
  await pages.filter({ hasText: 'Resultado' }).click();
  await expect(sheet.getByRole('table', { name: 'Resultado por parcela' })).toBeVisible();
  await expect(sheet).toContainText('Costes generales');

  await page.goto('/campo/campanas/no-existe');
  await expect(main).toContainText('Esta campaña no existe');
});

test('Cultivos tiene su resumen, su detalle y una ficha por cultivo', async ({ page }) => {
  await page.goto('/campo/cultivos');
  const main = page.getByRole('main');
  const tabs = main.getByRole('navigation', { name: 'Cultivos', exact: true }).getByRole('link');
  await expect(tabs).toHaveText(['Resumen', 'Cultivos', 'Detalle']);
  const metrics = main.getByRole('region', { name: 'Actividad y resultados' });
  // Las tarjetas se reparten por cultivos y, con uno elegido, por sus parcelas.
  await expect(metrics.locator('dl').first()).toContainText('Trigo blando');
  await metrics.getByLabel('Cultivo').selectOption({ label: 'Trigo blando' });
  await expect(metrics).toContainText('Trigo blando, del');
  await expect(metrics.locator('dl').first()).toContainText('El Llano');
  await expect(metrics.locator('dl').first()).not.toContainText('Viña Vieja');

  await tabs.filter({ hasText: 'Detalle' }).click();
  const list = main.getByRole('list', { name: 'Lista de cultivos' });
  const wheat = list.locator('> li').filter({ hasText: 'Trigo blando' });
  await expect(wheat).toContainText('El Llano');
  await expect(wheat).toContainText(/Rendimiento\s*[\d.]+ kg\/ha/);
  await list.getByRole('link', { name: 'Encina micorrizada', exact: true }).click();

  await expect(page).toHaveURL(/campo\/cultivos\/[\w-]{36}$/);
  const id = page.url().split('/').pop()!;
  const sheet = main.getByRole('region', { name: 'Ficha de Encina micorrizada' });
  const where = sheet.getByRole('region', { name: 'Dónde está' });
  await expect(where.getByRole('link')).toHaveCount(2);
  await expect(where).toContainText('Carrascal Alto');
  await expect(metrics).toContainText('Encina micorrizada, del');
  await metrics.getByRole('link', { name: 'Resultado' }).click();
  await expect(page).toHaveURL(new RegExp(`${id}/resultado`));
  const result = sheet.getByRole('table', { name: 'Resultado por parcela' });
  await expect(result.locator('tbody tr')).toHaveCount(2);

  const pages = sheet.getByRole('navigation', { name: 'Ficha del cultivo' }).getByRole('link');
  await expect(pages).toHaveText(['Resumen', 'Parcelas', 'Labores', 'Cosechas', 'Resultado']);
  await pages.filter({ hasText: 'Labores' }).click();
  await expect(sheet.locator('tbody tr').first()).toContainText('Encina micorrizada');
  await expect(sheet.locator('tbody tr').filter({ hasNotText: 'Encina micorrizada' })).toHaveCount(0);
  await sheet.getByLabel('Parcela').selectOption({ label: 'La Umbría' });
  await expect(sheet.locator('tbody tr').filter({ hasNotText: 'La Umbría' })).toHaveCount(0);
  await sheet.getByRole('link', { name: 'Buscar por texto, tipo o fecha' }).click();
  await expect(main.getByRole('combobox', { name: 'Cultivo' }).locator('option:checked')).toHaveText(
    'Encina micorrizada',
  );

  // Desde el cultivo se elige la parcela.
  await page.goto(`/campo/cultivos/${id}/parcelas`);
  await sheet.getByRole('button', { name: 'Añadir a una parcela' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Cultivo', { exact: true }).locator('option:checked')).toHaveText(
    'Encina micorrizada',
  );
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Parcela')).toBeFocused();
  await page.keyboard.press('Escape');
  await sheet.getByRole('link', { name: 'Carrascal Alto' }).first().click();
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Carrascal Alto');

  await page.setViewportSize({ width: 360, height: 780 });
  for (const tab of ['', '/parcelas', '/labores', '/cosechas', '/resultado']) {
    await page.goto(`/campo/cultivos/${id}${tab}`);
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Encina micorrizada');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  }
  await page.goto('/campo/cultivos/no-existe');
  await expect(main).toContainText('Este cultivo no existe');
});

test('la agenda lleva arriba lo de hoy y la dirección antigua entra en ella', async ({ page }) => {
  const boxes = async () => {
    const [tasks, today] = [allTasks(page), page.getByRole('region', { name: 'Hoy', exact: true })];
    await expect(today.getByRole('heading', { name: 'Mis tareas' })).toBeVisible();
    return [(await tasks.boundingBox())!, (await today.boundingBox())!] as const;
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/hoy');
  await expect(page).toHaveURL(/\/agenda$/);
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Hoy' })).toHaveCount(0);
  let [tasks, today] = await boxes();
  expect(today.y + today.height).toBeLessThan(tasks.y);
  expect(today.width).toBeCloseTo(tasks.width, 0);

  // En el móvil va antes lo de hoy, salvo al llegar por un enlace a unas tareas concretas.
  await page.setViewportSize({ width: 390, height: 844 });
  [tasks, today] = await boxes();
  expect(today.y).toBeLessThan(tasks.y);
  await page.goto('/agenda?vista=lista');
  [tasks, today] = await boxes();
  expect(today.y).toBeGreaterThan(tasks.y);
});

test('completar una tarea se guarda y se puede deshacer', async ({ page }) => {
  await page.goto('/agenda?vista=lista');
  const task = allTasks(page).getByRole('checkbox', { name: /Pedir analítica/ });
  await expect(task).toHaveAttribute('aria-checked', 'false');
  await task.click();
  await expect(page.locator('mw-toasts')).toContainText('Hecho');
  const saved = page.waitForResponse((r) => r.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(task).toHaveAttribute('aria-checked', 'false');
});

test('si el servidor falla, la tarea vuelve a su estado', async ({ page }) => {
  await page.route('**/api/v1/tasks/*', (r) => r.fulfill({ status: 500, json: {} }));
  await page.goto('/agenda?vista=lista');
  const task = allTasks(page).getByRole('checkbox', { name: /Limpiar destilador/ });
  await task.click();
  await expect(page.locator('mw-toasts')).toContainText('No se ha podido guardar');
  await expect(task).toHaveAttribute('aria-checked', 'false');
});

test('las labores se filtran y ordenan desde la dirección', async ({ page }) => {
  await page.goto('/campo/labores/detalle');
  await page.getByRole('button', { name: 'Riego', exact: true }).click();
  await expect(page).toHaveURL(/kind=riego/);
  await expect(page.locator('tbody tr').first()).toContainText('Riego');
  await page.getByRole('button', { name: 'Página siguiente' }).click();
  await expect(page.getByText(/^13–24 de/)).toBeVisible();
  await page.getByRole('searchbox').fill('goteo');
  await expect(page).toHaveURL(/q=goteo/);
  await expect(page).not.toHaveURL(/page=/);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('Nada con estos filtros')).toBeVisible();
});

test('el buscador rápido lleva a una parcela con el teclado', async ({ page }) => {
  // Respuesta lenta a propósito: Intro llega antes que las parcelas.
  await page.route('**/api/v1/dashboard', async (r) => {
    await new Promise((done) => setTimeout(done, 800));
    await r.continue();
  });
  await page.goto('/sistema');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Buscar' }).fill('vina');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/campo/);
  await expect(page.getByRole('heading', { name: 'Viña Vieja' })).toBeVisible();
});

for (const path of [
  '/',
  '/avisos',
  '/campo/parcelas/lista',
  '/campo/cultivos/lista',
  '/campo/campanas/lista',
  '/campo/fincas/lista',
  '/campo/cosechas/lista',
  '/almacen/productos/lista',
  '/almacen/material/lista',
  '/almacen/lotes/lista',
  '/clientes/lista',
  '/proveedores/lista',
  '/equipo/lista',
  '/agenda',
  '/agenda?vista=semana',
  '/agenda?vista=lista',
  '/campo',
  '/campo/detalle',
  '/campo/parcelas',
  '/campo/parcelas/detalle',
  '/campo/parcelas/nueva',
  '/campo/cultivos',
  '/campo/cultivos/detalle',
  '/campo/campanas',
  '/campo/campanas/detalle',
  '/campo/fincas',
  '/campo/fincas/detalle',
  '/campo/labores',
  '/campo/labores/detalle',
  '/campo/cosechas',
  '/campo/cosechas/detalle',
  '/almacen',
  '/almacen/movimientos',
  '/almacen/lotes',
  '/ventas',
  '/ventas/pedidos?payment=pending&from=2026-01-01',
  '/clientes',
  '/clientes/detalle',
  '/costes',
  '/costes/detalle',
  '/costes/detalle?from=2026-01-01&to=2026-12-31',
  '/costes/gastos',
  '/costes/compras',
  '/proveedores',
  '/proveedores/detalle',
  '/?from=2025-01-01&to=2026-12-31',
  '/almacen/detalle',
  '/almacen/material',
  '/almacen/material/detalle',
  '/almacen/lotes/detalle',
  '/almacen/productos',
  '/almacen/productos/detalle',
  '/equipo',
  '/equipo/detalle',
  '/empresa',
  '/empresa/detalle',
  '/empresa/datos',
  '/cuenta',
  '/sistema',
])
  for (const width of [360, 768, 1100, 1920])
    test(`sin desbordes ni errores en ${path} a ${width} px`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await noTiles(page);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });

test('una sección vacía se explica centrada, con su dibujo debajo y a todo el ancho', async ({ page }) => {
  await page.route('**/api/v1/items**', (route) => route.fulfill({ json: [] }));
  await page.goto('/almacen/material/detalle');
  const main = page.getByRole('main');
  const title = main.getByText('Todavía no hay material');
  await expect(title).toBeVisible();
  const [text, scene, panel, header] = await Promise.all(
    [
      title,
      main.locator('mw-scene'),
      main.getByRole('region', { name: 'Artículos' }),
      main.locator('header'),
    ].map(async (l) => (await l.first().boundingBox())!),
  );
  expect(scene!.y).toBeGreaterThan(text!.y + text!.height);
  expect(panel!.width).toBeCloseTo(header!.width, 0);
  const middle = (b: { x: number; width: number }) => b.x + b.width / 2;
  expect(Math.abs(middle(text!) - middle(panel!))).toBeLessThan(2);
  expect(Math.abs(middle(scene!) - middle(panel!))).toBeLessThan(2);
});

test('cada subsección tiene su listado en una pestaña propia', async ({ page }) => {
  const main = page.getByRole('main');
  for (const [path, name] of [
    ['/campo/parcelas', 'Parcelas'],
    ['/campo/cultivos', 'Cultivos'],
    ['/campo/campanas', 'Campañas'],
    ['/campo/fincas', 'Fincas'],
    ['/campo/cosechas', 'Cosechas'],
    ['/almacen/productos', 'Productos'],
    ['/almacen/material', 'Materiales'],
    ['/almacen/lotes', 'Lotes'],
    ['/clientes', 'Clientes'],
    ['/proveedores', 'Proveedores'],
    ['/equipo', 'Personas'],
  ] as const) {
    await page.goto(path);
    const tabs = main.locator('mw-tabs nav').getByRole('link');
    await expect(tabs).toHaveText(['Resumen', name, 'Detalle']);
    const listing = main.getByRole('region', { name: /^Listado de / });
    await expect(main.locator('mw-metric-cards, mw-campaign-comparison').first()).toBeVisible();
    await expect(listing).toHaveCount(0);
    await tabs.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`${path}/lista$`));
    await expect(listing.getByRole('listitem').first()).toBeVisible();
    await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'page');
  }
});

test('los listados se ven en tarjetas o en lista', async ({ page }) => {
  await page.goto('/almacen/material/lista');
  const main = page.getByRole('main');
  const listing = main.getByRole('region', { name: 'Listado de materiales' });
  const items = listing.getByRole('list', { name: 'Existencias de material' });
  await expect(items.getByRole('link').first()).toBeVisible();
  await listing.getByRole('button', { name: 'Ver en lista' }).click();
  await page.reload();
  await expect(listing.getByRole('button', { name: 'Ver en lista' })).toHaveAttribute('aria-pressed', 'true');
  await items.getByRole('link').first().click();
  await expect(page).toHaveURL(/almacen\/articulos\//);
  await expect(page.getByRole('contentinfo')).toContainText(`Copyright © ${new Date().getFullYear()}`);
});

test('sin datos, el Dashboard dice por dónde empezar: finca, parcelas, cultivos y labores', async ({
  page,
}) => {
  await page.goto('/');
  type Board = { farms: object[]; plots: { id: string; crop: string | null }[]; tasks: object[] };
  const full = await api<Board>(page, 'GET', '/dashboard');
  let board: Board = { ...full, farms: [], plots: [], tasks: [] };
  let crops: unknown[] = [];
  let work = false;
  await page.route('**/api/v1/dashboard', (r) => r.fulfill({ json: board }));
  await page.route('**/api/v1/crops**', (r) => (crops.length ? r.continue() : r.fulfill({ json: [] })));
  await page.route('**/api/v1/figures**', async (r) => {
    const response = await r.fetch();
    const json = (await response.json()) as object;
    await r.fulfill({ response, json: work ? json : { ...json, work: [] } });
  });
  const main = page.getByRole('main');
  const steps = main.getByRole('region', { name: 'Primeros pasos' });
  const current = steps.locator('[aria-current="step"]');
  await page.reload();
  await expect(main.getByRole('region', { name: 'Lo importante' })).toBeVisible();
  await expect(steps.getByRole('listitem')).toHaveCount(4);
  await expect(steps).toContainText('0 de 4 hechos');
  await expect(main).not.toContainText('Todavía no hay parcelas');
  await current.getByRole('button', { name: 'Nueva finca' }).click();
  await expect(page.getByRole('dialog', { name: 'Nueva finca' })).toBeVisible();

  board = { ...board, farms: full.farms.slice(0, 1) };
  await page.reload();
  await expect(current.getByRole('link', { name: 'Nueva parcela' })).toHaveAttribute('href', /finca=/);

  board = { ...board, plots: full.plots.slice(0, 1).map((p) => ({ ...p, crop: null })) };
  await page.reload();
  await expect(current.getByRole('button', { name: 'Nuevo cultivo' })).toBeVisible();
  crops = [1];
  await page.reload();
  await current.getByRole('button', { name: 'Añadir a una parcela' }).click();
  await expect(page.getByRole('dialog')).toContainText('Añadir cultivo a la parcela');

  board = full;
  await page.reload();
  await expect(current.getByRole('button', { name: 'Anotar labor' })).toBeVisible();
  work = true;
  await page.reload();
  await expect(main.getByRole('region', { name: 'Las Vegas' })).toBeVisible();
  await expect(steps).toHaveCount(0);
});

test('sin fincas, Parcelas manda a crear la finca primero', async ({ page }) => {
  await page.route('**/api/v1/dashboard', (r) => r.fulfill({ json: { farms: [], plots: [], tasks: [] } }));
  for (const path of ['/campo', '/campo/detalle', '/campo/parcelas', '/campo/parcelas/detalle']) {
    await page.goto(path);
    const main = page.getByRole('main');
    await expect(main).toContainText('Crea antes la finca y después dibuja en ella sus parcelas.');
    await expect(main.getByRole('button', { name: 'Nueva finca' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'Nueva parcela' })).toHaveCount(0);
  }
});

test('sin datos, las tarjetas de Campo, Almacén y Empresa llevan un dibujo', async ({ page }) => {
  const empty = { items: [], total: 0, page: 1, pageSize: 100 };
  for (const [url, json] of [
    ['dashboard', { farms: [], plots: [], tasks: [] }],
    ['crops**', []],
    ['campaigns**', []],
    ['items**', []],
    ['customers**', []],
    ['lots**', empty],
  ] as const)
    await page.route(`**/api/v1/${url}`, (r) => r.fulfill({ json }));
  await page.route('**/api/v1/figures**', async (r) => {
    const response = await r.fetch();
    const json = (await response.json()) as object;
    await r.fulfill({ response, json: { ...json, work: [], sales: [], costs: [] } });
  });
  for (const [path, name, count] of [
    ['/campo', 'Campo', 6],
    ['/almacen', 'Almacén', 3],
    ['/empresa', 'Empresa', 5],
  ] as const) {
    await page.goto(path);
    const cards = page.getByRole('navigation', { name: `Páginas de ${name}` }).getByRole('link');
    await expect(cards).toHaveCount(count);
    for (const card of await cards.all())
      // Equipo enseña a las personas, que siempre hay alguna.
      await expect(card.locator('> span').first().locator('path, mw-initials').first()).toBeAttached();
  }
});
