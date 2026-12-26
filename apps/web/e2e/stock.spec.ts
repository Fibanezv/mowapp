import { expect, type Page, test } from '@playwright/test';
import type { ActivityView, ItemView, Page as Paged, PlotView } from '@mowapp/shared';
import { api, signIn } from './people';

/** Los artículos que empiezan por «e2e » se quitan de la base local al terminar. */
const unique = (name: string) => `e2e ${name} ${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const addItem = (page: Page, name: string, more: object = {}) =>
  api<ItemView>(page, 'POST', '/items', {
    name,
    category: 'insumo',
    unit: 'kg',
    min: '',
    unitCost: '',
    cropId: '',
    trackLots: false,
    notes: '',
    ...more,
  });
const enter = (page: Page, itemId: string, quantity: string, lotCode = '') =>
  api(page, 'POST', '/movements', {
    itemId,
    kind: 'entrada',
    quantity,
    date: today(),
    reason: 'Compra',
    lotId: '',
    lotCode,
    expiresAt: '',
  });
const left = async (page: Page, id: string) => (await api<ItemView>(page, 'GET', `/items/${id}`)).quantity;

test('un artículo se crea, entra, sale, se anula y se archiva', async ({ page }) => {
  const name = unique('Sulfato');
  const dialog = page.getByRole('dialog');
  await page.goto('/almacen/material/detalle');
  await page.getByRole('button', { name: 'Añadir material' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Nombre')).toBeFocused();
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Unidad', { exact: true }).fill('kg');
  await dialog.getByLabel('Avisar si baja de').fill('5');
  await dialog.getByLabel('Coste medio por unidad').fill('0,385');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('searchbox').fill(name);
  const row = page.getByRole('region', { name: 'Artículos' }).getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('Bajo mínimo');
  await row.getByRole('link', { name }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  const stock = page.getByRole('region', { name: 'Existencias' });
  await stock.getByRole('button', { name: 'Entrada' }).click();
  await dialog.getByLabel('Cantidad').fill('12,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(stock).toContainText('12,5 kg');
  await expect(stock).not.toContainText('Por debajo del mínimo');

  await stock.getByRole('button', { name: 'Salida' }).click();
  await dialog.getByLabel('Cantidad').fill('13');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toContainText('Solo quedan 12,5 kg');
  await dialog.getByLabel('Cantidad').fill('2,5');
  await dialog.getByLabel('Motivo').fill('Merma');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(stock).toContainText('10 kg');

  const tabs = page.getByRole('navigation', { name: 'Ficha del artículo' });
  // Los movimientos tienen su pestaña.
  await tabs.getByRole('link', { name: 'Movimientos' }).click();
  await page
    .getByRole('row', { name: /Merma/ })
    .getByRole('button', { name: /^Acciones de/ })
    .click();
  await page.getByRole('button', { name: 'Anular', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anular movimiento' }).click();
  const moves = page.getByRole('main').locator('tbody tr');
  await expect(moves).toHaveCount(3);
  await expect(moves.filter({ hasText: 'Anulado' })).toHaveCount(1);

  await tabs.getByRole('link', { name: 'Resumen' }).click();
  await expect(stock).toContainText('12,5 kg');
  // Las cifras no cuentan lo anulado.
  const metrics = page.getByRole('region', { name: 'Entradas y salidas' });
  await expect(metrics.getByRole('listitem').filter({ hasText: 'Entradas' })).toContainText('12,5 kg');
  await expect(metrics.getByRole('listitem').filter({ hasText: 'Otras salidas' })).toContainText('0 kg');

  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByRole('status')).toContainText('Todavía quedan 12,5 kg');
  await stock.getByRole('button', { name: 'Corregir existencias' }).click();
  await dialog.getByLabel('Cantidad que hay de verdad').fill('0');
  await dialog.getByLabel('Motivo').fill('Recuento');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(stock).toContainText('0 kg');
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/almacen\/material$/);
  await page.getByRole('link', { name: /^Archivados/ }).click();
  await page.getByRole('searchbox').fill(name);
  await page.getByRole('button', { name: `Acciones de ${name}` }).click();
  await expect(page.getByRole('button', { name: 'Recuperar' })).toBeVisible();
});

test('una herramienta se añade desde su página y está también en el resumen del almacén', async ({
  page,
}) => {
  const name = unique('Tijeras');
  // La dirección antigua sigue valiendo.
  await page.goto('/almacen/herramientas');
  await expect(page).toHaveURL(/almacen\/material$/);
  await page.getByRole('button', { name: 'Añadir material' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Categoría').selectOption({ label: 'Herramienta' });
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Unidad', { exact: true }).fill('ud');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/almacen/material/detalle');
  const list = page.getByRole('region', { name: 'Artículos' });
  await page.getByRole('button', { name: 'Herramientas' }).click();
  await expect(list.getByRole('link', { name })).toBeVisible();
  await expect(list).not.toContainText('Consumible');
  await page.goto('/almacen');
  await page.getByRole('region', { name: 'Herramientas' }).getByRole('link', { name }).click();
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/almacen\/material$/);
});

test('una cosecha entra en el almacén al anotarla y su lote dice de dónde viene', async ({ page }) => {
  const name = unique('Trufa');
  const notes = unique('Búsqueda');
  const item = await addItem(page, name, { category: 'cosecha', trackLots: true });
  const dialog = page.getByRole('dialog');
  await page.goto('/cosechas/todas');
  await page.getByRole('button', { name: 'Anotar cosecha' }).click();
  await dialog.getByLabel('Parcela').selectOption({ label: 'La Umbría' });
  await dialog.getByLabel('Cantidad').fill('3,25');
  await dialog.getByLabel('Unidad').fill('kg');
  await dialog.getByLabel('Notas').fill(notes);
  await dialog.getByLabel(/Guardar en el almacén/).check();
  await dialog.getByLabel('Artículo').selectOption({ label: `${name} (kg)` });
  await expect(dialog.getByLabel('Lote')).not.toHaveValue('');
  await dialog.getByLabel('Lote').fill('E2E-1');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto(`/almacen/lotes/detalle?itemId=${item.id}`);
  await page.getByRole('button', { name: /E2E-1/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lote E2E-1');
  await expect(page.getByRole('region', { name: 'Existencias' })).toContainText('3,25 kg');
  // Del lote a su cosecha, que dice a dónde fue, y vuelta.
  await page
    .getByRole('region', { name: 'Origen' })
    .getByRole('link', { name: /La Umbría/ })
    .click();
  await expect(page).toHaveURL(/\/cosechas\/[\w-]{36}$/);
  await expect(page.getByRole('region', { name: 'A dónde fue' })).toContainText(/Almacén\s*3,25 kg/);
  await page
    .getByRole('list', { name: 'Lotes de esta cosecha' })
    .getByRole('link', { name: /E2E-1/ })
    .click();
  await page
    .getByRole('navigation', { name: 'Ficha del lote' })
    .getByRole('link', { name: 'Movimientos' })
    .click();
  await page
    .getByRole('row', { name: /Cosecha/ })
    .getByRole('button', { name: /^Acciones de/ })
    .click();
  await page.getByRole('button', { name: 'Anular', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anular movimiento' }).click();
  await page
    .getByRole('navigation', { name: 'Ficha del lote' })
    .getByRole('link', { name: 'Resumen' })
    .click();
  await expect(page.getByRole('region', { name: 'Existencias' })).toContainText('0 kg');

  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(notes)}`);
  expect(found.items.map((a) => a.stored)).toEqual([0]);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);
});

test('desde el móvil, lo que gasta una labor baja las existencias y vuelve al borrarla', async ({
  page,
  browser,
}) => {
  const [compost, copper] = [unique('Compost'), unique('Cobre')];
  const a = await addItem(page, compost);
  const b = await addItem(page, copper, { trackLots: true });
  await enter(page, a.id, '100');
  await enter(page, b.id, '10', 'CU-1');
  const plots = await api<PlotView[]>(page, 'GET', '/plots');

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const phone = await context.newPage();
  await signIn(phone, 'campo');
  await phone.goto('/agenda');
  await phone.getByRole('button', { name: 'Tratamiento', exact: true }).click();
  const dialog = phone.getByRole('dialog');
  await dialog.getByLabel('Parcela').selectOption(plots.find((p) => p.name === 'Los Almendros')!.id);
  await dialog.getByLabel('Material del almacén').selectOption({ label: compost });
  await dialog.getByLabel('Cantidad (kg)').fill('101');
  await dialog.getByLabel('Otro material').selectOption({ label: copper });
  await expect(dialog.getByLabel('Lote 2')).toHaveValue(/.+/);
  await dialog.getByLabel('Cantidad 2 (kg)').fill('1,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toContainText('Solo quedan 100 kg');
  await dialog.getByLabel('Cantidad (kg)').fill('40');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  expect([await left(page, a.id), await left(page, b.id)]).toEqual([60, 8.5]);

  // Al corregirla se quita el primer producto: sus existencias vuelven.
  const saved = phone.getByRole('button', { name: new RegExp(copper) });
  await saved.click();
  await dialog.getByLabel('Material', { exact: true }).selectOption({ label: 'Quitar de la lista' });
  await expect(dialog.getByLabel('Cantidad (kg)')).toHaveValue('1,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  expect([await left(page, a.id), await left(page, b.id)]).toEqual([100, 8.5]);

  await phone.getByRole('link', { name: /Almacén/ }).click();
  await phone
    .getByRole('navigation', { name: 'Almacén', exact: true })
    .getByRole('link', { name: 'Detalle' })
    .click();
  await phone.getByRole('button', { name: new RegExp(`^${copper}`) }).click();
  await phone.getByRole('link', { name: 'Movimientos' }).click();
  await expect(phone.getByText('Tratamiento en Los Almendros').first()).toBeVisible();
  await expect(phone.getByRole('button', { name: /^(Anular|Editar|Entrada$)/ })).toHaveCount(0);

  await phone.goto('/agenda');
  await saved.click();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await phone.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(saved).toHaveCount(0);
  expect(await left(page, b.id)).toBe(10);
  await context.close();
});

test('Almacén reúne los productos, el material y los lotes', async ({ page }) => {
  await page.goto('/almacen');
  const main = page.getByRole('main');
  await expect(main.getByRole('navigation', { name: 'Almacén', exact: true }).getByRole('link')).toHaveText([
    'Resumen',
    'Detalle',
    'Movimientos',
  ]);
  await expect(main.getByRole('navigation', { name: 'Páginas de Almacén' }).getByRole('link')).toHaveText([
    /Productos/,
    /Lotes/,
    /Materiales/,
  ]);
  // Con un artículo elegido, las cifras van en su unidad.
  const metrics = main.getByRole('region', { name: 'Entradas y salidas' });
  await metrics.getByLabel('Artículo').selectOption({ label: 'Trufa negra' });
  await expect(page).toHaveURL(/itemId=/);
  await expect(metrics).toContainText('Trufa negra, del');
  await expect(metrics.locator('.figure').first()).toHaveText(/ kg$/);
  await metrics.getByRole('link', { name: 'Entradas' }).click();
  await expect(page).toHaveURL(/almacen\/movimientos\?.*kind=entrada/);
  const moves = main.locator('tbody tr');
  await expect(moves.first()).toContainText('+');
  // Lo guardado dice de qué parcelas viene; las cosechas son de Campo.
  await page.goto('/almacen/productos');
  await expect(main.locator('mw-tile').filter({ hasText: 'De qué parcelas viene' })).toContainText(
    'Carrascal Alto',
  );
  await main.getByRole('link', { name: 'Ver cosechas' }).click();
  await expect(page).toHaveURL(/campo\/cosechas$/);
  await expect(main).not.toContainText('Guardado en el almacén');
  await page.goto('/almacen/detalle');
  for (const name of ['Productos', 'Lotes con existencias', 'Materiales'])
    await expect(main.getByRole('table', { name })).toBeVisible();
  await main.getByRole('table', { name: 'Lotes con existencias' }).getByRole('button').first().click();
  await expect(main.getByRole('heading', { level: 1 })).toContainText('Lote');
});
