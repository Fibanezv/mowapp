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
  await page.goto('/almacen');
  await page.getByRole('button', { name: 'Nuevo artículo' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Nombre')).toBeFocused();
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Unidad', { exact: true }).fill('kg');
  await dialog.getByLabel('Avisar si baja de').fill('5');
  await dialog.getByLabel('Coste medio por unidad').fill('0,385');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('searchbox').fill(name);
  const row = page.getByRole('link', { name: new RegExp(name) });
  await expect(row).toContainText('Bajo mínimo');
  await row.click();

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

  await page.getByRole('button', { name: /^Anular Merma/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anular movimiento' }).click();
  await expect(stock).toContainText('12,5 kg');
  const moves = page.getByRole('list', { name: 'Movimientos' }).getByRole('listitem');
  await expect(moves).toHaveCount(3);
  await expect(moves.filter({ hasText: 'Anulado' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByRole('status')).toContainText('Todavía quedan 12,5 kg');
  await stock.getByRole('button', { name: 'Corregir existencias' }).click();
  await dialog.getByLabel('Cantidad que hay de verdad').fill('0');
  await dialog.getByLabel('Motivo').fill('Recuento');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(stock).toContainText('0 kg');
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/almacen$/);
  await page.getByRole('button', { name: 'Ver archivados' }).click();
  await page.getByRole('searchbox').fill(name);
  await expect(page.getByRole('button', { name: `Recuperar ${name}` })).toBeVisible();
});

test('una herramienta se añade desde su página y está también en el almacén', async ({ page }) => {
  const name = unique('Tijeras');
  await page.goto('/almacen/herramientas');
  await page.getByRole('button', { name: 'Añadir', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Categoría').locator('option:checked')).toHaveText('Material');
  await dialog.getByLabel('Nombre').fill(name);
  await dialog.getByLabel('Unidad', { exact: true }).fill('ud');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  const list = page.getByRole('region', { name: 'Artículos' });
  await expect(list.getByRole('link', { name: new RegExp(name) })).toBeVisible();
  await expect(list).not.toContainText('Insumo');
  await page.goto('/almacen');
  await list.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/almacen$/);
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

  await page.goto(`/almacen/lotes?itemId=${item.id}`);
  await page.getByRole('button', { name: /E2E-1/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lote E2E-1');
  await expect(page.getByRole('region', { name: 'Existencias' })).toContainText('3,25 kg');
  await expect(page.getByRole('region', { name: 'Origen' })).toContainText('La Umbría');
  await page.getByRole('button', { name: /^Anular Cosecha/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Anular movimiento' }).click();
  await expect(page.getByRole('region', { name: 'Existencias' })).toContainText('0 kg');

  const found = await api<Paged<ActivityView>>(page, 'GET', `/activities?q=${encodeURIComponent(notes)}`);
  expect(found.items.map((a) => a.stored)).toEqual([0]);
  await api(page, 'DELETE', `/activities/${found.items[0]!.id}`);
});

test('desde el móvil, los insumos de una labor bajan las existencias y vuelven al borrarla', async ({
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
  await phone.getByRole('button', { name: 'Insumo' }).click();
  const dialog = phone.getByRole('dialog');
  await dialog.getByLabel('Parcela').selectOption(plots.find((p) => p.name === 'Los Almendros')!.id);
  await dialog.getByLabel('Producto del almacén').selectOption({ label: compost });
  await dialog.getByLabel('Cantidad (kg)').fill('101');
  await dialog.getByLabel('Otro producto').selectOption({ label: copper });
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
  await dialog.getByLabel('Producto', { exact: true }).selectOption({ label: 'Quitar de la lista' });
  await expect(dialog.getByLabel('Cantidad (kg)')).toHaveValue('1,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  expect([await left(page, a.id), await left(page, b.id)]).toEqual([100, 8.5]);

  await phone.getByRole('link', { name: /Almacén/ }).click();
  await phone.getByRole('link', { name: new RegExp(copper) }).click();
  await expect(phone.getByText('Insumo en Los Almendros').first()).toBeVisible();
  await expect(phone.getByRole('button', { name: /Anular|Editar|Entrada/ })).toHaveCount(0);

  await phone.goto('/agenda');
  await saved.click();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await phone.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(saved).toHaveCount(0);
  expect(await left(page, b.id)).toBe(10);
  await context.close();
});
