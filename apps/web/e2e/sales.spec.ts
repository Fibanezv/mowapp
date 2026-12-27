import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import type { CustomerView, ItemView, OrderDetail } from '@mowapp/shared';
import { api, noTiles, signIn } from './people';

/** Lo que empieza por «e2e » se quita de la base local al terminar. */
const unique = (name: string) => `e2e ${name} ${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const addCustomer = (page: Page, name: string) =>
  api<CustomerView>(page, 'POST', '/customers', {
    name,
    taxId: '',
    email: '',
    phone: '',
    address: '',
    deliveryAddress: '',
    notes: '',
  });
const addItem = async (page: Page, name: string, quantity: string) => {
  const more = { category: 'cosecha', unit: 'kg', min: '', unitCost: '', cropId: '', notes: '' };
  const item = await api<ItemView>(page, 'POST', '/items', { name, trackLots: false, ...more });
  await api(page, 'POST', '/movements', {
    itemId: item.id,
    kind: 'entrada',
    quantity,
    date: today(),
    reason: 'Compra',
    lotId: '',
    lotCode: '',
    expiresAt: '',
  });
  return item;
};
const addOrder = (page: Page, customerId: string, itemId: string, more: object = {}) =>
  api<OrderDetail>(page, 'POST', '/orders', {
    key: randomUUID(),
    customerId,
    date: today(),
    dueAt: '',
    notes: '',
    lines: [{ itemId, lotId: '', description: '', quantity: '2', unitPrice: '10' }],
    confirm: true,
    ...more,
  });
const stock = async (page: Page, id: string) => {
  const { quantity, reserved } = await api<ItemView>(page, 'GET', `/items/${id}`);
  return [quantity, reserved];
};

test('de la parcela al cobro', async ({ page }) => {
  test.setTimeout(60_000);
  await noTiles(page);
  const [plot, crop, campaign] = [unique('Bancal'), unique('Tomate'), unique('Campaña')];
  const [item, buyer] = [unique('Tomate rosa'), unique('Frutería')];
  const year = Number(today().slice(0, 4));
  const dialog = page.getByRole('dialog');
  const save = async (name = 'Guardar') => {
    await dialog.getByRole('button', { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };

  // Parcela, cultivo, campaña y siembra.
  await page.goto('/campo/parcelas/nueva');
  await page.getByLabel('Nombre').fill(plot);
  await page.getByLabel('Superficie').fill('0,5');
  await page.getByRole('button', { name: 'Guardar parcela' }).click();
  const sheet = page.getByRole('region', { name: `Ficha de ${plot}` });
  await expect(sheet).toBeVisible();
  const file = page.url();
  await page.getByRole('navigation').getByRole('link', { name: 'Cultivos' }).first().click();
  await page.getByRole('button', { name: 'Nuevo cultivo' }).click();
  await dialog.getByLabel('Nombre').fill(crop);
  await save();
  await page.getByRole('link', { name: 'Campañas' }).click();
  await page.getByRole('button', { name: 'Nueva campaña' }).click();
  await dialog.getByLabel('Nombre').fill(campaign);
  await dialog.getByLabel('Empieza').fill(`${year - 1}-10-01`);
  await dialog.getByLabel('Termina').fill(`${year}-12-31`);
  await save();
  await page.goto(`${file}/cultivos`);
  await sheet.getByRole('button', { name: 'Añadir cultivo' }).click();
  await dialog.getByLabel('Cultivo', { exact: true }).selectOption({ label: crop });
  await dialog.getByLabel('Campaña').selectOption({ label: campaign });
  await save();
  await expect(sheet.getByRole('listitem').filter({ hasText: campaign })).toContainText(crop);

  // Labor.
  await sheet.getByRole('link', { name: 'Labores' }).click();
  await sheet.getByRole('button', { name: 'Anotar labor' }).click();
  await dialog.getByLabel('Horas').fill('3');
  await dialog.getByLabel('Notas').fill('Entutorado');
  await save();
  await expect(sheet.getByRole('row').filter({ hasText: 'Entutorado' })).toContainText('3 h');

  // Artículo y cosecha, que entra en el almacén con su lote.
  await page.goto('/almacen/productos');
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  await dialog.getByLabel('Nombre').fill(item);
  await dialog.getByLabel('Unidad', { exact: true }).fill('kg');
  await dialog.getByLabel('Cultivo').selectOption({ label: crop });
  await dialog.getByLabel(/Llevar por lotes/).check();
  await save();
  await page.goto('/campo/cosechas');
  await page.getByRole('button', { name: 'Anotar cosecha' }).click();
  await dialog.getByLabel('Parcela').selectOption({ label: plot });
  await dialog.getByLabel('Cantidad').fill('20');
  await dialog.getByLabel('Unidad').fill('kg');
  await dialog.getByLabel(/Guardar en el almacén/).check();
  await expect(dialog.getByLabel('Artículo').locator('option:checked')).toHaveText(`${item} (kg)`);
  await dialog.getByLabel('Lote').fill('E2E-ROSA');
  await save();

  // Cliente y pedido confirmado.
  await page.goto('/clientes/detalle');
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByLabel('Nombre')).toBeFocused();
  await dialog.getByLabel('Nombre').fill(buyer);
  await save();
  await page.getByRole('link', { name: new RegExp(buyer) }).click();
  await page.getByRole('button', { name: 'Nuevo pedido', exact: true }).click();
  await expect(dialog.getByLabel('Cliente').locator('option:checked')).toHaveText(buyer);
  await dialog.getByLabel('Producto', { exact: true }).selectOption({ label: item });
  await expect(dialog.getByLabel('Lote').locator('option:checked')).toContainText('E2E-ROSA');
  await dialog.getByLabel('Cantidad (kg)').fill('25');
  await dialog.getByLabel('Precio por kg (€)').fill('2,5');
  await dialog.getByLabel('Otro producto').selectOption({ label: 'Otro concepto (sin almacén)' });
  await dialog.getByLabel('Concepto 2').fill('Reparto');
  await dialog.getByLabel('Cantidad 2').fill('1');
  await dialog.getByLabel('Precio 2 (€)').fill('5');
  await dialog.getByLabel(/Confirmar al guardar/).check();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toContainText('Solo quedan 20 kg');
  await dialog.getByLabel('Cantidad (kg)').fill('12');
  await expect(dialog).toContainText('Total del pedido: 35,00 €');
  await save();
  await page.locator('tbody').getByRole('button').click();

  // Entrega, cobro en dos partes y devolución.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Pedido \d+$/);
  const state = page.getByRole('region', { name: 'Situación' });
  await expect(state).toContainText('Confirmado');
  await page.getByRole('button', { name: 'Entregar' }).click();
  await save('Marcar como entregado');
  await expect(state).toContainText('Entregado');
  await state.getByRole('button', { name: 'Anotar cobro' }).click();
  await expect(dialog.getByLabel('Importe')).toHaveValue('35');
  await dialog.getByLabel('Importe').fill('36');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toContainText('Solo faltan por cobrar 35,00');
  await dialog.getByLabel('Importe').fill('15');
  await save();
  await expect(state).toContainText('20,00 €');
  await page.getByRole('button', { name: 'Anotar devolución' }).click();
  await dialog.getByLabel(new RegExp(`^${item}`)).fill('2');
  await save('Anotar devolución');
  await expect(state.locator('.figure')).toHaveText('30,00 €');
  await state.getByRole('button', { name: 'Anotar cobro' }).click();
  await dialog.getByLabel('Forma de pago').selectOption({ label: 'Bizum' });
  await save();
  await expect(state).not.toContainText('Anotar cobro');
  await expect(page.getByRole('region', { name: 'Cobros' }).getByRole('listitem')).toHaveCount(2);

  // El lote cuenta todo el recorrido y enlaza con el pedido.
  await page.getByRole('link', { name: 'Lote E2E-ROSA' }).click();
  await expect(page.getByRole('region', { name: 'Existencias' })).toContainText('10 kg');
  await expect(page.getByRole('region', { name: 'Origen' })).toContainText(plot);
  await page
    .getByRole('navigation', { name: 'Ficha del lote' })
    .getByRole('link', { name: 'Movimientos' })
    .click();
  const journey = page.getByRole('main').locator('tbody tr');
  await expect(journey).toHaveCount(3);
  await expect(journey.filter({ hasText: buyer })).not.toHaveCount(0);
  await journey
    .filter({ hasText: buyer })
    .first()
    .getByRole('button', { name: /^Acciones de/ })
    .click();
  await page.getByRole('button', { name: 'Ver el pedido' }).click();
  await expect(page).toHaveURL(/ventas\/pedidos/);

  // Y la venta sale en el resumen al elegir la campaña.
  await page.goto('/ventas');
  await page.getByLabel('Fechas').selectOption({ label: campaign });
  await expect(page).toHaveURL(new RegExp(`from=${year - 1}-10-01&to=${year}-12-31`));
  const sales = page.getByRole('region', { name: 'Pedidos y ventas' });
  await expect(sales).toContainText(`1 oct ${year - 1}`);
  await expect(sales.locator('mw-metric-cards > ul > li').first().locator('mw-bars li')).toHaveCount(15);
  await page.reload();
  await expect(sales).toContainText(`1 oct ${year - 1}`);
  await sales.getByRole('link', { name: 'Ventas' }).click();
  await expect(page).toHaveURL(new RegExp(`/ventas/pedidos\\?from=${year - 1}-10-01`));
  await expect(page.locator('tbody')).toContainText(buyer);
});

test('un borrador se confirma, se corrige, se anula y otro se elimina', async ({ page }) => {
  const name = unique('Miel');
  const item = await addItem(page, name, '10');
  const customer = await addCustomer(page, unique('Tienda'));
  const { id, number } = await addOrder(page, customer.id, item.id, { confirm: false });
  const dialog = page.getByRole('dialog');
  const alert = page.getByRole('alertdialog');
  const state = page.getByRole('region', { name: 'Situación' });
  await page.goto(`/ventas/pedidos?q=${number}&status=draft`);
  await page.getByRole('button', { name: new RegExp(`^${number}, ${customer.name}`) }).click();
  await expect(state).toContainText('Borrador');
  expect(await stock(page, item.id)).toEqual([10, 0]);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(state).toContainText('Confirmado');

  // Al corregirlo, lo que ya reservaba este pedido vuelve a contar como libre.
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(dialog).toContainText('Hay 10 kg.');
  await dialog.getByLabel('Cantidad (kg)').fill('9');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await stock(page, item.id)).toEqual([10, 9]);

  // Lo reservado no sale por otro lado.
  await page.goto(`/almacen/articulos/${item.id}`);
  const shelf = page.getByRole('region', { name: 'Existencias' });
  await expect(shelf).toContainText(/Libre\s*1 kg/);
  await shelf.getByRole('button', { name: 'Salida' }).click();
  await expect(dialog).toContainText('Hay 1 kg libres, 9 kg en pedidos.');
  await dialog.getByLabel('Cantidad').fill('2');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toContainText('Solo quedan 1 kg libres');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();

  await page.goto(`/ventas/pedidos/${id}`);
  await page.getByRole('button', { name: 'Anular' }).click();
  await alert.getByRole('button', { name: 'Anular pedido' }).click();
  await expect(state).toContainText('Anulado');
  await expect(page.getByRole('button', { name: /Editar|Entregar|cobro/ })).toHaveCount(0);
  expect(await stock(page, item.id)).toEqual([10, 0]);

  const draft = await addOrder(page, customer.id, item.id, { confirm: false });
  await page.goto(`/ventas/pedidos/${draft.id}`);
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await alert.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page).toHaveURL(/ventas\/pedidos$/);
});

test('con todo cobrado, una devolución deja dinero por devolver', async ({ page }) => {
  const item = await addItem(page, unique('Aceite'), '10');
  const customer = await addCustomer(page, unique('Bar'));
  const { id } = await addOrder(page, customer.id, item.id);
  const date = today();
  await api(page, 'POST', `/orders/${id}/deliver`, { date });
  const pay = { key: randomUUID(), amount: '20', method: 'efectivo', date, notes: '', refund: false };
  await api(page, 'POST', `/orders/${id}/payments`, pay);
  const dialog = page.getByRole('dialog');
  const state = page.getByRole('region', { name: 'Situación' });
  await page.goto(`/ventas/pedidos/${id}`);
  await page.getByRole('button', { name: 'Anotar devolución' }).click();
  await dialog.getByLabel('Lo devuelve todo').check();
  await dialog.getByRole('button', { name: 'Anotar devolución' }).click();
  await expect(state).toContainText('A devolver 20,00 €');
  await expect(page.getByRole('button', { name: 'Anotar devolución' })).toHaveCount(0);
  await state.getByRole('button', { name: 'Anotar dinero devuelto' }).click();
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(state).not.toContainText('A devolver');
  expect(await stock(page, item.id)).toEqual([10, 0]);

  // Se anulan el dinero devuelto y la devolución, y todo queda como antes.
  const alert = page.getByRole('alertdialog');
  await page.getByRole('button', { name: /^Anular el cobro de −20/ }).click();
  await alert.getByRole('button', { name: 'Anular cobro' }).click();
  await expect(state).toContainText('A devolver 20,00 €');
  await page.getByRole('button', { name: /^Anular la devolución/ }).click();
  await alert.getByRole('button', { name: 'Anular devolución' }).click();
  await expect(state).toContainText('Cobrado');
  await expect(state.locator('.figure')).toHaveText('20,00 €');
  expect(await stock(page, item.id)).toEqual([8, 0]);
});

test('lo pendiente de cobro lleva a sus pedidos', async ({ page }) => {
  const item = await addItem(page, unique('Queso'), '5');
  const customer = await addCustomer(page, unique('Mercado'));
  await addOrder(page, customer.id, item.id, { date: '2026-01-05', dueAt: '2026-01-20' });
  await page.goto('/ventas');
  await page.getByRole('link', { name: /^Vencido/ }).click();
  await expect(page).toHaveURL(/ventas\/pedidos\?payment=overdue/);
  await page.getByRole('searchbox').fill(customer.name);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('20,00 €, vencido');
});

test('quien trabaja en el campo no ve las ventas', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signIn(page, 'campo');
  const farm = page.locator('mw-farm-card').first();
  await expect(farm).toContainText('Trabajo');
  await expect(farm).not.toContainText('Ventas');
  await expect(page.getByRole('link', { name: 'Ventas' })).toHaveCount(0);
  for (const path of ['ventas', 'clientes', 'empresa/detalle']) {
    await page.goto(`/${path}`);
    await expect(page).not.toHaveURL(new RegExp(path));
  }
  await context.close();
});

test('un pedido enseña sus pasos, su cliente y su albarán, y la lista se descarga', async ({ page }) => {
  const item = await addItem(page, unique('Miel'), '5');
  const customer = await addCustomer(page, unique('Ultramarinos'));
  await addOrder(page, customer.id, item.id, { date: '2026-01-05', dueAt: '2026-01-20' });
  await addOrder(page, customer.id, item.id, { date: '2026-01-06', dueAt: '2026-01-20' });
  const main = page.getByRole('main');
  await page.goto(`/clientes/${customer.id}/pedidos`);
  const download = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Descargar para Excel' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await main.locator('tbody').getByRole('button').first().click();

  await expect(main.locator('mw-steps li')).toHaveText([/Borrador/, /Confirmado/, /Entregado/, /Cobrado/]);
  await expect(main.getByRole('region', { name: 'Cliente' }).getByRole('listitem').last()).toContainText(
    /Pedido \d+/,
  );
  await main.getByRole('link', { name: 'Albarán' }).click();
  const paper = main.getByRole('article');
  await expect(paper).toContainText(customer.name);
  await expect(paper).toContainText('Total');
  await main.getByLabel('Con precios').uncheck();
  await expect(paper).not.toContainText('€');
  // En el papel solo sale el albarán.
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('mw-root > header')).toBeHidden();
  await expect(main.getByRole('button', { name: /Imprimir/ })).toBeHidden();
  await expect(paper).toBeVisible();
});

test('Clientes tiene su resumen, su detalle y una ficha con pestañas', async ({ page }) => {
  const item = await addItem(page, unique('Requesón'), '5');
  const customer = await addCustomer(page, unique('Colmado'));
  await addOrder(page, customer.id, item.id, { date: '2026-01-05', dueAt: '2026-01-20' });
  // La dirección de antes sigue llevando a la página.
  await page.goto('/ventas/clientes');
  await expect(page).toHaveURL(/:4200\/clientes$/);
  const main = page.getByRole('main');
  await expect(main.getByRole('navigation', { name: 'Clientes' }).getByRole('link')).toHaveText([
    'Resumen',
    'Clientes',
    'Detalle',
  ]);
  const metrics = main.getByRole('region', { name: 'Pedidos y ventas' });
  await metrics.getByRole('combobox', { name: 'Cliente' }).selectOption({ label: customer.name });
  await expect(page).toHaveURL(new RegExp(`customerId=${customer.id}`));
  await expect(metrics).toContainText(`${customer.name}, del`);

  await page.goto('/clientes/detalle?mostrar=pendiente');
  await main.getByRole('searchbox').fill(customer.name);
  const card = main.getByRole('row').filter({ hasText: customer.name });
  await expect(card).toContainText('20,00 €');
  await card.getByRole('link', { name: customer.name }).click();
  await expect(page).toHaveURL(new RegExp(`/clientes/${customer.id}$`));
  await expect(main.getByRole('region', { name: 'Saldo' })).toContainText('Vencido');
  await main
    .getByRole('navigation', { name: 'Ficha del cliente' })
    .getByRole('link', { name: 'Pedidos' })
    .click();
  await expect(page).toHaveURL(/pedidos$/);
  await expect(main.locator('tbody tr')).toHaveCount(1);

  // Se archiva desde su ficha y se recupera desde los archivados.
  await main.getByRole('button', { name: `Acciones de ${customer.name}` }).click();
  await main.getByRole('button', { name: 'Archivar' }).click();
  await expect(page).toHaveURL(/clientes$/);
  await main.getByRole('link', { name: /^Archivados/ }).click();
  await main.getByRole('button', { name: `Acciones de ${customer.name}` }).click();
  await main.getByRole('button', { name: 'Recuperar' }).click();
  await expect(page.getByRole('status')).toContainText('Recuperado');
});
