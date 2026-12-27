import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import type { ActivityView, ItemView, PlotView, PurchaseDetail, SupplierView } from '@mowapp/shared';
import { api, noTiles, signIn } from './people';

/** Lo que empieza por «e2e » se quita de la base local al terminar. */
const unique = (name: string) => `e2e ${name} ${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const addSupplier = (page: Page, name: string) =>
  api<SupplierView>(page, 'POST', '/suppliers', {
    name,
    taxId: '',
    email: '',
    phone: '',
    address: '',
    notes: '',
  });
const addItem = (page: Page, name: string, trackLots = false) =>
  api<ItemView>(page, 'POST', '/items', {
    name,
    trackLots,
    category: 'insumo',
    unit: 'kg',
    min: '',
    unitCost: '',
    cropId: '',
    notes: '',
  });
const addPlot = (page: Page, name: string) =>
  api<PlotView>(page, 'POST', '/plots', {
    name,
    kind: 'parcela',
    farmId: '',
    location: '',
    declaredAreaHa: '2',
    irrigation: '',
    soil: '',
    reference: '',
    notes: '',
    ring: [],
  });
const stock = async (page: Page, id: string) => {
  const { quantity, unitCost } = await api<ItemView>(page, 'GET', `/items/${id}`);
  return [quantity, unitCost];
};

test('de la compra al coste de la parcela', async ({ page }) => {
  test.setTimeout(60_000);
  await noTiles(page);
  const [supplier, plain, tracked] = [unique('Cooperativa'), unique('Abono'), unique('Cobre')];
  const [item, lots] = [await addItem(page, plain), await addItem(page, tracked, true)];
  const plot = await addPlot(page, unique('Bancal'));
  const dialog = page.getByRole('dialog');
  const save = async (name = 'Guardar') => {
    await dialog.getByRole('button', { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };

  // Proveedor y compra, que queda por recibir.
  await page.goto('/costes/proveedores');
  await expect(page).toHaveURL(/:4200\/proveedores$/);
  await page.goto('/proveedores/detalle');
  await page.getByRole('button', { name: 'Nuevo proveedor' }).click();
  await dialog.getByLabel('Nombre').fill(supplier);
  await save();
  await page.getByRole('link', { name: new RegExp(supplier) }).click();
  await page.getByRole('button', { name: 'Nueva compra', exact: true }).click();
  await expect(dialog.getByLabel('Proveedor').locator('option:checked')).toHaveText(supplier);
  await dialog.getByLabel('Factura o albarán').fill('F-20');
  await dialog.getByLabel('Artículo', { exact: true }).selectOption({ label: plain });
  await dialog.getByLabel('Cantidad (kg)').fill('100');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Precio por kg (€)')).toBeFocused();
  await dialog.getByLabel('Precio por kg (€)').fill('0,5');
  await dialog.getByLabel('Otro artículo').selectOption({ label: tracked });
  await dialog.getByLabel('Cantidad 2 (kg)').fill('4');
  await dialog.getByLabel('Precio por kg 2 (€)').fill('10');
  await expect(dialog.getByLabel('Lote 2')).toHaveValue(/^\d{6}$/);
  await dialog.getByLabel('Otro artículo').selectOption({ label: 'Otro concepto (sin almacén)' });
  await dialog.getByLabel('Concepto 3').fill('Portes');
  await dialog.getByLabel('Cantidad 3').fill('1');
  await dialog.getByLabel('Precio 3 (€)').fill('6');
  await expect(dialog).toContainText('Total de la compra: 96,00 €');
  await dialog.getByLabel(/Ya la he recibido/).uncheck();
  await save();
  await page.locator('tbody').getByRole('button', { name: /F-20/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compra F-20');
  const state = page.getByRole('region', { name: 'Situación' });
  await expect(state).toContainText('Por recibir');
  expect(await stock(page, item.id)).toEqual([0, null]);

  // Se recibe y entra en el almacén con su precio.
  await page.getByRole('button', { name: 'Recibir' }).click();
  await dialog.getByLabel(`Lote de ${tracked}`).fill('');
  await dialog.getByRole('button', { name: 'Meter en el almacén' }).click();
  await expect(dialog.getByLabel(`Lote de ${tracked}`)).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel(`Lote de ${tracked}`).fill('E2E-CU');
  await save('Meter en el almacén');
  await expect(state).toContainText('Recibida');
  expect(await stock(page, item.id)).toEqual([100, 0.5]);
  expect(await stock(page, lots.id)).toEqual([4, 10]);
  await page.getByRole('link', { name: 'Lote E2E-CU' }).click();
  await page
    .getByRole('navigation', { name: 'Ficha del lote' })
    .getByRole('link', { name: 'Movimientos' })
    .click();
  const move = page.getByRole('row').filter({ hasText: `de ${supplier}` });
  await move.getByRole('button', { name: /^Acciones de/ }).click();
  await page.getByRole('button', { name: 'Ver la compra' }).click();

  // Una labor gasta parte, con horas a su precio.
  await page.goto('/campo/labores/detalle');
  await page.getByRole('button', { name: 'Anotar labor' }).click();
  await dialog.getByLabel('Tipo').selectOption({ label: 'Tratamiento' });
  await dialog.getByLabel('Parcela').selectOption({ label: plot.name });
  await dialog.getByLabel('Material del almacén').selectOption({ label: plain });
  await dialog.getByLabel('Cantidad (kg)').fill('40');
  await expect(dialog.getByLabel('Coste por hora')).toHaveCount(0);
  await dialog.getByLabel('Horas').fill('2');
  await dialog.getByLabel('Personas').fill('3');
  await dialog.getByLabel('Coste por hora (€)').fill('10');
  await save();
  await page.getByRole('searchbox').fill(plain);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('80,00 €');

  // El gasto de la parcela y el resumen.
  await page.goto('/costes');
  const spent = page.getByRole('region', { name: 'Gastos', exact: true });
  await spent.getByRole('button', { name: 'Anotar gasto' }).click();
  await dialog.getByLabel('Importe (€)').fill('20');
  await dialog.getByLabel('Concepto').fill('e2e Desbroce');
  await dialog.getByLabel('Parcela').selectOption({ label: plot.name });
  await save();
  await expect(spent.locator('tbody')).toContainText('e2e Desbroce');
  await expect(
    page.getByRole('region', { name: 'Compras', exact: true }).getByRole('button', { name: 'Nueva compra' }),
  ).toBeVisible();
  await spent.getByRole('link', { name: 'Ver todos los gastos' }).click();
  await expect(page).toHaveURL(/costes\/gastos$/);
  await page.getByRole('main').getByRole('link', { name: 'Costes', exact: true }).click();
  const tabs = page.getByRole('navigation', { name: 'Costes', exact: true });
  await expect(tabs.getByRole('link')).toHaveText(['Resumen', 'Detalle']);
  await tabs.getByRole('link', { name: 'Detalle' }).click();
  await expect(page.getByRole('region', { name: 'Costes por cultivo' })).toBeVisible();
  const row = page
    .getByRole('region', { name: 'Costes por parcela' })
    .locator('tbody tr')
    .filter({ hasText: plot.name });
  await expect(row.locator('td')).toContainText(['60,00 €', '20,00 €', '20,00 €', '100,00 €', '50,00 €']);
  await row.getByRole('button').click();
  await expect(page).toHaveURL(new RegExp(`parcelas/${plot.id}/resultado`));

  // El resumen de costes y el del proveedor.
  await page.goto('/costes');
  const metrics = page.getByRole('region', { name: 'Costes por mes' });
  await expect(metrics.getByRole('heading', { level: 3 })).toHaveText([
    'Costes',
    'Mano de obra',
    'Material usado',
    'Gastos',
  ]);
  await metrics.getByRole('link', { name: 'Gastos' }).click();
  await expect(page).toHaveURL(/costes\/gastos\?from=/);
  await page.goto('/proveedores/lista');
  await page
    .getByRole('list', { name: 'Proveedores' })
    .getByRole('link', { name: new RegExp(supplier) })
    .click();
  await expect(page.getByRole('region', { name: 'Compras y gastos en total' })).toContainText('96,00 €');
  await expect(page.getByRole('region', { name: 'Últimas compras' })).toContainText('F-20');
  await page.goto(`/costes/gastos?plotId=${plot.id}`);

  // El gasto se corrige y se elimina.
  await page.getByRole('button', { name: /e2e Desbroce/ }).click();
  await dialog.getByLabel('Importe (€)').fill('25,5');
  await save();
  await expect(page.locator('tbody tr')).toContainText('25,50 €');
  await page.getByRole('button', { name: /e2e Desbroce/ }).click();
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Nada con estos filtros')).toBeVisible();
});

test('una compra recibida se corrige, se deshace y se elimina', async ({ page }) => {
  const item = await addItem(page, unique('Semilla'));
  const supplier = await addSupplier(page, unique('Vivero'));
  const { id } = await api<PurchaseDetail>(page, 'POST', '/purchases', {
    key: randomUUID(),
    supplierId: supplier.id,
    date: today(),
    reference: '',
    notes: '',
    lines: [{ itemId: item.id, description: '', quantity: '10', unitPrice: '2', lotCode: '', expiresAt: '' }],
    receive: true,
  });
  const dialog = page.getByRole('dialog');
  const alert = page.getByRole('alertdialog');
  await page.goto(`/costes/compras?q=${encodeURIComponent(item.name)}`);
  await page.locator('tbody').getByRole('button').click();
  const state = page.getByRole('region', { name: 'Situación' });
  await expect(state.locator('.figure')).toHaveText('20,00 €');
  await page.getByRole('button', { name: 'Editar' }).click();
  await dialog.getByLabel(/precio por kg/).fill('2,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(state.locator('.figure')).toHaveText('25,00 €');
  expect(await stock(page, item.id)).toEqual([10, 2.5]);

  await page.getByRole('button', { name: 'Deshacer recepción' }).click();
  await alert.getByRole('button', { name: 'Deshacer recepción' }).click();
  await expect(state).toContainText('Por recibir');
  expect((await stock(page, item.id))[0]).toBe(0);
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(dialog.getByLabel(/Ya la he recibido/)).not.toBeChecked();
  await dialog.getByLabel('Cantidad (kg)').fill('4');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(state.locator('.figure')).toHaveText('10,00 €');
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await alert.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/costes\/compras$/);
  await expect(page.getByRole('heading', { name: 'Compras' })).toBeVisible();
  await api(page, 'DELETE', `/suppliers/${supplier.id}`);
  expect(id).toBeTruthy();
});

test('una entrada a mano con precio cambia el coste medio', async ({ page }) => {
  const item = await addItem(page, unique('Cuerda'));
  const dialog = page.getByRole('dialog');
  const shelf = page.getByRole('region', { name: 'Existencias' });
  await page.goto(`/almacen/articulos/${item.id}`);
  for (const [quantity, price] of [
    ['10', '1'],
    ['30', '2'],
  ] as const) {
    await shelf.getByRole('button', { name: 'Entrada' }).click();
    await dialog.getByLabel('Cantidad').fill(quantity);
    await dialog.getByLabel('Precio por kg (€)').fill(price);
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toHaveCount(0);
  }
  const facts = page.getByRole('region', { name: 'Datos del artículo' });
  await expect(facts).toContainText('1,75 € por kg');
  await expect(facts).toContainText('70,00 €');
});

test('quien trabaja en el campo no ve los costes', async ({ page, browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const other = await context.newPage();
  await signIn(other, 'campo');
  await expect(other.getByRole('link', { name: 'Costes' })).toHaveCount(0);
  for (const path of ['costes/compras', 'proveedores']) {
    await other.goto(`/${path}`);
    await expect(other).not.toHaveURL(new RegExp(path));
  }
  await other.goto('/campo/labores/detalle');
  await expect(other.locator('tbody tr').first()).toBeVisible();
  await expect(other.getByRole('columnheader', { name: 'Coste' })).toHaveCount(0);
  await other.getByRole('button', { name: 'Anotar labor' }).click();
  await other.getByLabel('Horas').fill('2');
  await expect(other.getByLabel('Personas')).toBeVisible();
  await expect(other.getByLabel(/Coste por hora/)).toHaveCount(0);
  await context.close();
  const { items } = await api<{ items: ActivityView[] }>(page, 'GET', '/activities');
  expect(items[0]!.cost).not.toBeNull();
});
