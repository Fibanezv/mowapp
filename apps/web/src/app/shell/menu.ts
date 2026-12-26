import { computed, inject, Injectable, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type { Permission } from '@mowapp/shared';
import { Session } from '../core/session';
import type { IconName } from '../ui/icon';

export interface MenuPage {
  path: string;
  label: string;
  icon: IconName;
  needs?: Permission;
}
export interface MenuSection extends MenuPage {
  pages: MenuPage[];
}

/** Las secciones y lo que cuelga de cada una. De aquí salen el menú, la barra del móvil y el buscador. */
const SECTIONS: MenuSection[] = [
  { path: '/', label: 'Dashboard', icon: 'panel', pages: [] },
  {
    path: '/agenda',
    label: 'Agenda',
    icon: 'agenda',
    pages: [],
  },
  {
    path: '/campo',
    label: 'Campo',
    icon: 'plots',
    pages: [
      { path: '/campo/fincas', label: 'Fincas', icon: 'farm' },
      { path: '/campo/parcelas', label: 'Parcelas', icon: 'plot' },
      { path: '/campo/cultivos', label: 'Cultivos', icon: 'crop' },
      { path: '/campo/campanas', label: 'Campañas', icon: 'repeat' },
      { path: '/campo/cosechas', label: 'Cosechas', icon: 'harvest' },
      { path: '/campo/labores', label: 'Labores', icon: 'work' },
    ],
  },
  {
    path: '/almacen',
    label: 'Almacén',
    icon: 'stock',
    pages: [
      { path: '/almacen/productos', label: 'Productos', icon: 'product' },
      { path: '/almacen/lotes', label: 'Lotes', icon: 'orders' },
      { path: '/almacen/material', label: 'Materiales', icon: 'tool' },
    ],
  },
  {
    path: '/empresa',
    label: 'Empresa',
    icon: 'company',
    pages: [
      { path: '/costes', label: 'Costes', icon: 'payments', needs: 'costs.manage' },
      { path: '/proveedores', label: 'Proveedores', icon: 'truck', needs: 'costs.manage' },
      { path: '/ventas', label: 'Ventas', icon: 'sales', needs: 'sales.view' },
      { path: '/clientes', label: 'Clientes', icon: 'customers', needs: 'sales.view' },
      { path: '/equipo', label: 'Equipo', icon: 'team', needs: 'team.manage' },
    ],
  },
];

@Injectable({ providedIn: 'root' })
export class Menu {
  private readonly session = inject(Session);
  private readonly url = signal('/');

  constructor() {
    const router = inject(Router);
    router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) this.url.set(e.urlAfterRedirects.split(/[?#]/)[0]!);
    });
  }

  readonly sections = computed(() =>
    SECTIONS.map((s) => ({ ...s, pages: s.pages.filter((p) => !p.needs || this.session.can(p.needs)) })),
  );
  /** Página del menú en la que se está: la dirección más larga que coincide. */
  readonly current = computed(() => {
    const url = this.url();
    const inside = ({ path }: MenuPage) => url === path || (path !== '/' && url.startsWith(`${path}/`));
    return this.sections()
      .flatMap((s) => [s, ...s.pages])
      .filter(inside)
      .reduce<string>((best, p) => (p.path.length > best.length ? p.path : best), '');
  });
  readonly section = computed(() => {
    const current = this.current();
    return this.sections().find((s) => s.path === current || s.pages.some((p) => p.path === current)) ?? null;
  });
  /** Páginas de la sección abierta, para el móvil. */
  readonly siblings = computed<MenuPage[]>(() => {
    const s = this.section();
    if (!s?.pages.length) return [];
    return [s, ...s.pages];
  });
}
