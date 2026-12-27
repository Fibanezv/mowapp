import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PageNotices } from '../widgets/page-notices';

/** Mueve una fila que no cabe para que se vea entero uno de sus enlaces. */
export const reveal = (nav: HTMLElement, tab: HTMLElement) =>
  requestAnimationFrame(() => {
    const [box, own] = [nav.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (own.left < box.left || own.right > box.right)
      nav.scrollLeft += own.left - box.left - (box.width - own.width) / 2;
  });

/** Páginas de una misma sección. */
@Component({
  selector: 'mw-tabs',
  imports: [PageNotices, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-line mb-5 flex items-center border-b' },
  styles: `
    .on {
      color: var(--ink);
      box-shadow: inset 0 -2px 0 var(--primary);
    }
  `,
  template: `<nav
      #nav
      class="relative -mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto"
      [attr.aria-label]="label()"
    >
      @for (t of tabs(); track t.path) {
        <a
          #tab
          class="text-ink-2 hover:text-ink flex min-h-11 items-center px-3 font-medium whitespace-nowrap"
          [routerLink]="t.path"
          routerLinkActive="on"
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="exact"
          (isActiveChange)="$event && reveal(nav, tab)"
          >{{ t.label }}</a
        >
      }
    </nav>
    <mw-page-notices [path]="tabs()[0]!.path" />`,
})
export class Tabs {
  readonly label = input.required<string>();
  readonly tabs = input.required<{ path: string; label: string }[]>();
  /** En el móvil no caben todas: la que se está viendo no puede quedar fuera. */
  protected readonly reveal = reveal;
  protected readonly exact = {
    paths: 'exact',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  } as const;
}

export const FIELD_TABS = [
  { path: '/campo', label: 'Resumen' },
  { path: '/campo/detalle', label: 'Detalle' },
];
export const FARM_TABS = [
  { path: '/campo/fincas', label: 'Resumen' },
  { path: '/campo/fincas/lista', label: 'Fincas' },
  { path: '/campo/fincas/detalle', label: 'Detalle' },
];
export const PLOT_TABS = [
  { path: '/campo/parcelas', label: 'Resumen' },
  { path: '/campo/parcelas/lista', label: 'Parcelas' },
  { path: '/campo/parcelas/detalle', label: 'Detalle' },
];
export const CROP_TABS = [
  { path: '/campo/cultivos', label: 'Resumen' },
  { path: '/campo/cultivos/lista', label: 'Cultivos' },
  { path: '/campo/cultivos/detalle', label: 'Detalle' },
];
export const CAMPAIGN_TABS = [
  { path: '/campo/campanas', label: 'Resumen' },
  { path: '/campo/campanas/lista', label: 'Campañas' },
  { path: '/campo/campanas/detalle', label: 'Detalle' },
];
export const WORK_TABS = [
  { path: '/campo/labores', label: 'Resumen' },
  { path: '/campo/labores/detalle', label: 'Detalle' },
];
export const HARVEST_TABS = [
  { path: '/campo/cosechas', label: 'Resumen' },
  { path: '/campo/cosechas/lista', label: 'Cosechas' },
  { path: '/campo/cosechas/detalle', label: 'Detalle' },
];
export const SALES_TABS = [
  { path: '/ventas', label: 'Resumen' },
  { path: '/ventas/pedidos', label: 'Detalle' },
];
export const COSTS_TABS = [
  { path: '/costes', label: 'Resumen' },
  { path: '/costes/detalle', label: 'Detalle' },
];
export const CUSTOMER_TABS = [
  { path: '/clientes', label: 'Resumen' },
  { path: '/clientes/lista', label: 'Clientes' },
  { path: '/clientes/detalle', label: 'Detalle' },
];
export const SUPPLIER_TABS = [
  { path: '/proveedores', label: 'Resumen' },
  { path: '/proveedores/lista', label: 'Proveedores' },
  { path: '/proveedores/detalle', label: 'Detalle' },
];
export const TEAM_TABS = [
  { path: '/equipo', label: 'Resumen' },
  { path: '/equipo/lista', label: 'Personas' },
  { path: '/equipo/detalle', label: 'Detalle' },
];
export const COMPANY_TABS = [
  { path: '/empresa', label: 'Resumen' },
  { path: '/empresa/datos', label: 'Datos' },
  { path: '/empresa/detalle', label: 'Detalle' },
];
export const STOCK_TABS = [
  { path: '/almacen', label: 'Resumen' },
  { path: '/almacen/detalle', label: 'Detalle' },
  { path: '/almacen/movimientos', label: 'Movimientos' },
];
export const PRODUCT_TABS = [
  { path: '/almacen/productos', label: 'Resumen' },
  { path: '/almacen/productos/lista', label: 'Productos' },
  { path: '/almacen/productos/detalle', label: 'Detalle' },
];
export const MATERIAL_TABS = [
  { path: '/almacen/material', label: 'Resumen' },
  { path: '/almacen/material/lista', label: 'Materiales' },
  { path: '/almacen/material/detalle', label: 'Detalle' },
];
export const LOT_TABS = [
  { path: '/almacen/lotes', label: 'Resumen' },
  { path: '/almacen/lotes/lista', label: 'Lotes' },
  { path: '/almacen/lotes/detalle', label: 'Detalle' },
];
