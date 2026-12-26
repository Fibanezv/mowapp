import { inject, Injectable, Injector } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type {
  ActivityView,
  CampaignView,
  CustomerView,
  ItemView,
  Page,
  PlantingView,
  SupplierView,
  TaskView,
} from '@mowapp/shared';
import { Toasts } from '../ui/toasts';
import { Records } from './records';

/**
 * Abre el formulario que pide la dirección, como `?editar=articulo:<id>`: así un aviso lleva derecho a lo que
 * hay que cambiar. Al abrirlo se quita de la dirección, para que volver atrás no lo abra otra vez.
 */
@Injectable({ providedIn: 'root' })
export class OpenFromLink {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);

  /** Desde el arranque de la aplicación. */
  listen() {
    this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const params = this.router.parseUrl(e.urlAfterRedirects).queryParamMap;
      const asked = params.get('editar');
      if (!asked) return;
      const [kind, id] = asked.split(':');
      const day = params.get('dia') ?? '';
      void this.router
        .navigate([], { queryParams: { editar: null }, queryParamsHandling: 'merge', replaceUrl: true })
        .then(() => (kind && id ? this.open(kind, id, day) : undefined));
    });
  }

  private async open(kind: string, id: string, day: string) {
    try {
      if (!(await this.edit(kind, id, day))) this.toasts.show('Lo que buscas ya no existe.', 'error');
    } catch {
      this.toasts.show('No se ha podido abrir. Inténtalo otra vez.', 'error');
    }
  }

  /** `false` si ya no está. Los formularios se cargan al necesitarlos. */
  private async edit(kind: string, id: string, day: string): Promise<boolean> {
    const own = <T extends { id: string }>(rows: T[]) => rows.find((r) => r.id === id);
    const show = <T>(row: T | undefined, open: (row: T) => unknown) => {
      if (row) void open(row);
      return !!row;
    };
    if (kind === 'cliente') {
      const { SalesEditors } = await import('../pages/sales-editors');
      const row = await this.records.get<CustomerView>(`/customers/${id}`);
      return show(row, (r) => this.injector.get(SalesEditors).customer(r));
    }
    if (kind === 'proveedor') {
      const { CostsEditors } = await import('../pages/costs-editors');
      const row = await this.records.get<SupplierView>(`/suppliers/${id}`);
      return show(row, (r) => this.injector.get(CostsEditors).supplier(r));
    }
    const { Editors } = await import('../pages/editors');
    const editors = this.injector.get(Editors);
    switch (kind) {
      case 'tarea': {
        const span = day ? `&from=${day}&to=${day}` : '';
        const page = await this.records.get<Page<TaskView>>(`/tasks?state=all&pageSize=100${span}`);
        return show(own(page.items), (r) => editors.openTask(r));
      }
      case 'siembra':
        return show(own(await this.records.get<PlantingView[]>('/plantings')), (r) =>
          editors.planting(r, r.plotId),
        );
      case 'siembra-nueva':
        void editors.planting(undefined, id);
        return true;
      case 'campana':
        return show(own(await this.records.get<CampaignView[]>('/campaigns')), (r) => editors.campaign(r));
      case 'labor':
        return show(await this.records.get<ActivityView>(`/activities/${id}`), (r) => editors.activity(r));
      case 'articulo':
        return show(await this.records.get<ItemView>(`/items/${id}`), (r) => editors.item(r));
      default:
        return false;
    }
  }
}
