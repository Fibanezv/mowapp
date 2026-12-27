import { inject, isDevMode } from '@angular/core';
import type { CanDeactivateFn, Routes } from '@angular/router';
import {
  campaignFile,
  cropFile,
  customerFile,
  farmFile,
  itemFile,
  lotFile,
  personFile,
  plotFile,
  supplierFile,
} from './pages/place-tabs';
import { allowed, companyFigures, passwordPending, signedIn, signedOut } from './core/session';
import { Confirm } from './ui/confirm';

/** Avisa antes de salir de un formulario con cambios sin guardar. */
const unsaved: CanDeactivateFn<{ dirty(): boolean }> = (page) =>
  !page?.dirty() ||
  inject(Confirm).ask({
    title: '¿Salir sin guardar?',
    text: 'Se perderán los cambios de esta parcela.',
    action: 'Salir sin guardar',
  });

export const routes: Routes = [
  {
    path: 'entrar',
    title: 'Iniciar sesión · Mowapp',
    canActivate: [signedOut],
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  {
    path: 'contrasena',
    title: 'Elige tu contraseña · Mowapp',
    canActivate: [passwordPending],
    loadComponent: () => import('./pages/first-password').then((m) => m.FirstPasswordPage),
  },
  {
    path: '',
    canActivate: [signedIn],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Dashboard · Mowapp',
        loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage),
      },
      // Dirección antigua: lo del día está ahora en la agenda.
      { path: 'hoy', redirectTo: 'agenda' },
      // Lo que había en «Más» está en el menú de cada sección.
      { path: 'mas', redirectTo: 'empresa' },
      {
        path: 'avisos',
        title: 'Avisos · Mowapp',
        loadComponent: () => import('./pages/notices').then((m) => m.NoticesPage),
      },
      {
        path: 'agenda',
        title: 'Agenda · Mowapp',
        loadComponent: () => import('./pages/agenda').then((m) => m.AgendaPage),
      },
      {
        path: 'campo',
        pathMatch: 'full',
        title: 'Campo · Mowapp',
        loadComponent: () => import('./pages/field-summary').then((m) => m.FieldSummaryPage),
      },
      {
        path: 'campo/detalle',
        title: 'Detalle de Campo · Mowapp',
        loadComponent: () => import('./pages/field-detail').then((m) => m.FieldDetailPage),
      },
      {
        path: 'campo/parcelas',
        pathMatch: 'full',
        title: 'Parcelas · Mowapp',
        loadComponent: () => import('./pages/plots-summary').then((m) => m.PlotsSummaryPage),
      },
      {
        path: 'campo/parcelas/lista',
        title: 'Listado de parcelas · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/plots-summary').then((m) => m.PlotsSummaryPage),
      },
      {
        path: 'campo/parcelas/detalle',
        title: 'Detalle de Parcelas · Mowapp',
        loadComponent: () => import('./pages/plots-detail').then((m) => m.PlotsDetailPage),
      },
      {
        path: 'campo/parcelas/nueva',
        title: 'Nueva parcela · Mowapp',
        canActivate: [allowed('field.edit')],
        canDeactivate: [unsaved],
        loadComponent: () => import('./pages/plot-editor').then((m) => m.PlotEditorPage),
      },
      {
        path: 'campo/parcelas/:id/editar',
        title: 'Editar parcela · Mowapp',
        canActivate: [allowed('field.edit')],
        canDeactivate: [unsaved],
        loadComponent: () => import('./pages/plot-editor').then((m) => m.PlotEditorPage),
      },
      {
        matcher: plotFile,
        title: 'Ficha de la parcela · Mowapp',
        loadComponent: () => import('./pages/plot').then((m) => m.PlotPage),
      },
      {
        path: 'campo/cultivos',
        pathMatch: 'full',
        title: 'Cultivos · Mowapp',
        loadComponent: () => import('./pages/crops-summary').then((m) => m.CropsSummaryPage),
      },
      {
        path: 'campo/cultivos/lista',
        title: 'Listado de cultivos · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/crops-summary').then((m) => m.CropsSummaryPage),
      },
      {
        path: 'campo/cultivos/detalle',
        title: 'Detalle de Cultivos · Mowapp',
        loadComponent: () => import('./pages/crops-detail').then((m) => m.CropsDetailPage),
      },
      {
        matcher: cropFile,
        title: 'Ficha del cultivo · Mowapp',
        loadComponent: () => import('./pages/crop').then((m) => m.CropPage),
      },
      {
        path: 'campo/campanas',
        pathMatch: 'full',
        title: 'Campañas · Mowapp',
        loadComponent: () => import('./pages/campaigns-summary').then((m) => m.CampaignsSummaryPage),
      },
      {
        path: 'campo/campanas/lista',
        title: 'Listado de campañas · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/campaigns-summary').then((m) => m.CampaignsSummaryPage),
      },
      {
        path: 'campo/campanas/detalle',
        title: 'Detalle de Campañas · Mowapp',
        loadComponent: () => import('./pages/campaigns-detail').then((m) => m.CampaignsDetailPage),
      },
      {
        matcher: campaignFile,
        title: 'Ficha de la campaña · Mowapp',
        loadComponent: () => import('./pages/campaign').then((m) => m.CampaignPage),
      },
      {
        path: 'campo/fincas',
        pathMatch: 'full',
        title: 'Fincas · Mowapp',
        loadComponent: () => import('./pages/farms-summary').then((m) => m.FarmsSummaryPage),
      },
      {
        path: 'campo/fincas/lista',
        title: 'Listado de fincas · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/farms-summary').then((m) => m.FarmsSummaryPage),
      },
      {
        path: 'campo/fincas/detalle',
        title: 'Detalle de Fincas · Mowapp',
        loadComponent: () => import('./pages/farms-detail').then((m) => m.FarmsDetailPage),
      },
      {
        // Una sola ruta para todas sus pestañas: al cambiar, la ficha no se vuelve a cargar.
        matcher: farmFile,
        title: 'Ficha de la finca · Mowapp',
        loadComponent: () => import('./pages/farm').then((m) => m.FarmPage),
      },
      {
        path: 'campo/cosechas',
        pathMatch: 'full',
        title: 'Cosechas · Mowapp',
        loadComponent: () => import('./pages/harvest-summary').then((m) => m.HarvestSummaryPage),
      },
      {
        path: 'campo/cosechas/lista',
        title: 'Listado de cosechas · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/harvest-summary').then((m) => m.HarvestSummaryPage),
      },
      {
        path: 'campo/cosechas/detalle',
        title: 'Detalle de Cosechas · Mowapp',
        loadComponent: () => import('./pages/harvests').then((m) => m.HarvestsPage),
      },
      {
        path: 'campo/cosechas/:id',
        title: 'Cosecha · Mowapp',
        loadComponent: () => import('./pages/harvest').then((m) => m.HarvestPage),
      },
      {
        path: 'campo/labores',
        pathMatch: 'full',
        title: 'Labores · Mowapp',
        loadComponent: () => import('./pages/work-summary').then((m) => m.WorkSummaryPage),
      },
      {
        path: 'campo/labores/detalle',
        title: 'Detalle de Labores · Mowapp',
        loadComponent: () => import('./pages/activities').then((m) => m.ActivitiesPage),
      },
      // Direcciones antiguas.
      { path: 'labores', pathMatch: 'full', redirectTo: 'campo/labores' },
      { path: 'labores/detalle', redirectTo: 'campo/labores/detalle' },
      { path: 'labores/resumen', redirectTo: 'campo/labores' },
      { path: 'labores/todas', redirectTo: 'campo/labores/detalle' },
      { path: 'labores/cosechas', redirectTo: 'campo/cosechas' },
      { path: 'cosechas', pathMatch: 'full', redirectTo: 'campo/cosechas' },
      { path: 'cosechas/todas', redirectTo: 'campo/cosechas/detalle' },
      { path: 'cosechas/productos', redirectTo: 'almacen/productos' },
      { path: 'cosechas/:id', redirectTo: 'campo/cosechas/:id' },
      { path: 'almacen/herramientas', redirectTo: 'almacen/material' },
      {
        path: 'almacen',
        pathMatch: 'full',
        title: 'Almacén · Mowapp',
        loadComponent: () => import('./pages/stock-summary').then((m) => m.StockSummaryPage),
      },
      {
        path: 'almacen/detalle',
        title: 'Detalle de Almacén · Mowapp',
        loadComponent: () => import('./pages/stock-detail').then((m) => m.StockDetailPage),
      },
      {
        path: 'almacen/movimientos',
        title: 'Movimientos · Mowapp',
        loadComponent: () => import('./pages/movements').then((m) => m.MovementsPage),
      },
      {
        path: 'almacen/productos',
        pathMatch: 'full',
        title: 'Productos · Mowapp',
        loadComponent: () => import('./pages/products-summary').then((m) => m.ProductsSummaryPage),
      },
      {
        path: 'almacen/productos/lista',
        title: 'Listado de productos · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/products-summary').then((m) => m.ProductsSummaryPage),
      },
      {
        path: 'almacen/productos/detalle',
        title: 'Detalle de Productos · Mowapp',
        data: { group: 'harvest' },
        loadComponent: () => import('./pages/items').then((m) => m.ItemsPage),
      },
      {
        path: 'almacen/material',
        pathMatch: 'full',
        title: 'Materiales · Mowapp',
        loadComponent: () => import('./pages/material-summary').then((m) => m.MaterialSummaryPage),
      },
      {
        path: 'almacen/material/lista',
        title: 'Listado de materiales · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/material-summary').then((m) => m.MaterialSummaryPage),
      },
      {
        path: 'almacen/material/detalle',
        title: 'Detalle de Materiales · Mowapp',
        data: { group: 'material' },
        loadComponent: () => import('./pages/items').then((m) => m.ItemsPage),
      },
      {
        matcher: itemFile,
        title: 'Artículo · Mowapp',
        loadComponent: () => import('./pages/stock-item').then((m) => m.StockItemPage),
      },
      {
        path: 'almacen/lotes',
        pathMatch: 'full',
        title: 'Lotes · Mowapp',
        loadComponent: () => import('./pages/lots-summary').then((m) => m.LotsSummaryPage),
      },
      {
        path: 'almacen/lotes/lista',
        title: 'Listado de lotes · Mowapp',
        data: { onlyList: true },
        loadComponent: () => import('./pages/lots-summary').then((m) => m.LotsSummaryPage),
      },
      {
        path: 'almacen/lotes/detalle',
        title: 'Detalle de Lotes · Mowapp',
        loadComponent: () => import('./pages/lots').then((m) => m.LotsPage),
      },
      {
        matcher: lotFile,
        title: 'Lote · Mowapp',
        loadComponent: () => import('./pages/lot').then((m) => m.LotPage),
      },
      {
        path: 'ventas',
        canActivate: [allowed('sales.view')],
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Ventas · Mowapp',
            loadComponent: () => import('./pages/sales-summary').then((m) => m.SalesSummaryPage),
          },
          {
            path: 'pedidos',
            pathMatch: 'full',
            title: 'Pedidos · Mowapp',
            loadComponent: () => import('./pages/orders').then((m) => m.OrdersPage),
          },
          // Dirección antigua.
          { path: 'resumen', redirectTo: '' },
          {
            path: 'pedidos/:id',
            title: 'Pedido · Mowapp',
            loadComponent: () => import('./pages/order').then((m) => m.OrderPage),
          },
          {
            path: 'pedidos/:id/albaran',
            title: 'Albarán · Mowapp',
            loadComponent: () => import('./pages/delivery-note').then((m) => m.DeliveryNotePage),
          },
          { path: 'clientes', redirectTo: '/clientes' },
          { path: 'clientes/:id', redirectTo: '/clientes/:id' },
        ],
      },
      {
        path: 'costes',
        canActivate: [allowed('costs.manage')],
        children: [
          {
            path: '',
            title: 'Costes · Mowapp',
            loadComponent: () => import('./pages/costs-summary').then((m) => m.CostsSummaryPage),
          },
          {
            path: 'detalle',
            title: 'Detalle de Costes · Mowapp',
            loadComponent: () => import('./pages/costs-detail').then((m) => m.CostsDetailPage),
          },
          {
            path: 'gastos',
            title: 'Gastos · Mowapp',
            loadComponent: () => import('./pages/expenses').then((m) => m.ExpensesPage),
          },
          {
            path: 'compras',
            title: 'Compras · Mowapp',
            loadComponent: () => import('./pages/purchases').then((m) => m.PurchasesPage),
          },
          {
            path: 'compras/:id',
            title: 'Compra · Mowapp',
            loadComponent: () => import('./pages/purchase').then((m) => m.PurchasePage),
          },
          { path: 'proveedores', redirectTo: '/proveedores' },
          { path: 'proveedores/:id', redirectTo: '/proveedores/:id' },
        ],
      },
      {
        path: 'clientes',
        title: 'Clientes · Mowapp',
        canActivate: [allowed('sales.view')],
        loadComponent: () => import('./pages/customers-summary').then((m) => m.CustomersSummaryPage),
      },
      {
        path: 'clientes/lista',
        title: 'Listado de clientes · Mowapp',
        data: { onlyList: true },
        canActivate: [allowed('sales.view')],
        loadComponent: () => import('./pages/customers-summary').then((m) => m.CustomersSummaryPage),
      },
      {
        path: 'clientes/detalle',
        title: 'Detalle de Clientes · Mowapp',
        data: { group: 'customers' },
        canActivate: [allowed('sales.view')],
        loadComponent: () => import('./pages/parties').then((m) => m.PartiesPage),
      },
      {
        matcher: customerFile,
        title: 'Cliente · Mowapp',
        canActivate: [allowed('sales.view')],
        loadComponent: () => import('./pages/customer').then((m) => m.CustomerPage),
      },
      {
        path: 'proveedores',
        title: 'Proveedores · Mowapp',
        canActivate: [allowed('costs.manage')],
        loadComponent: () => import('./pages/suppliers-summary').then((m) => m.SuppliersSummaryPage),
      },
      {
        path: 'proveedores/lista',
        title: 'Listado de proveedores · Mowapp',
        data: { onlyList: true },
        canActivate: [allowed('costs.manage')],
        loadComponent: () => import('./pages/suppliers-summary').then((m) => m.SuppliersSummaryPage),
      },
      {
        path: 'proveedores/detalle',
        title: 'Detalle de Proveedores · Mowapp',
        data: { group: 'suppliers' },
        canActivate: [allowed('costs.manage')],
        loadComponent: () => import('./pages/parties').then((m) => m.PartiesPage),
      },
      {
        matcher: supplierFile,
        title: 'Proveedor · Mowapp',
        canActivate: [allowed('costs.manage')],
        loadComponent: () => import('./pages/supplier').then((m) => m.SupplierPage),
      },
      {
        path: 'equipo',
        title: 'Equipo · Mowapp',
        canActivate: [allowed('team.manage')],
        loadComponent: () => import('./pages/team-summary').then((m) => m.TeamSummaryPage),
      },
      {
        path: 'equipo/lista',
        title: 'Listado de personas · Mowapp',
        data: { onlyList: true },
        canActivate: [allowed('team.manage')],
        loadComponent: () => import('./pages/team-summary').then((m) => m.TeamSummaryPage),
      },
      {
        path: 'equipo/detalle',
        title: 'Detalle de Equipo · Mowapp',
        canActivate: [allowed('team.manage')],
        loadComponent: () => import('./pages/team').then((m) => m.TeamPage),
      },
      {
        matcher: personFile,
        title: 'Persona del equipo · Mowapp',
        canActivate: [allowed('team.manage')],
        loadComponent: () => import('./pages/person').then((m) => m.PersonPage),
      },
      {
        path: 'empresa',
        pathMatch: 'full',
        title: 'Empresa · Mowapp',
        canActivate: [companyFigures],
        loadComponent: () => import('./pages/company-summary').then((m) => m.CompanySummaryPage),
      },
      {
        path: 'empresa/detalle',
        title: 'Detalle de Empresa · Mowapp',
        canActivate: [companyFigures],
        loadComponent: () => import('./pages/company-detail').then((m) => m.CompanyDetailPage),
      },
      {
        path: 'empresa/datos',
        title: 'Datos de la empresa · Mowapp',
        loadComponent: () => import('./pages/organization').then((m) => m.OrganizationPage),
      },
      {
        path: 'cuenta',
        title: 'Mi cuenta · Mowapp',
        loadComponent: () => import('./pages/account').then((m) => m.AccountPage),
      },
      // La muestra de componentes es para desarrollar: no va en la aplicación publicada.
      ...(isDevMode()
        ? [
            {
              path: 'sistema',
              title: 'Componentes · Mowapp',
              loadComponent: () => import('./pages/system').then((m) => m.SystemPage),
            },
          ]
        : []),
      { path: '**', redirectTo: '/' },
    ],
  },
];
