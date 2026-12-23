import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../core/session';
import { Icon, type IconName } from '../ui/icon';

/** Las secciones que no caben en la barra del móvil. */
@Component({
  selector: 'mw-more',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-3xl' },
  template: `
    <h1 class="title mb-4 text-2xl">Más</h1>
    <nav aria-label="Más secciones">
      <ul class="panel">
        @for (s of sections(); track s.path) {
          <li class="border-line border-b last:border-0">
            <a
              [routerLink]="s.path"
              class="hover:bg-sunken flex min-h-16 items-center gap-4 px-4 py-2 leading-snug"
            >
              <mw-icon class="text-primary" [name]="s.icon" [size]="22" />
              <span class="flex-1"
                ><span class="block font-medium">{{ s.label }}</span
                ><span class="text-ink-2 text-sm">{{ s.text }}</span></span
              >
              <mw-icon name="right" [size]="18" />
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class MorePage {
  private readonly session = inject(Session);
  protected readonly sections = computed(() => {
    const list: { path: string; label: string; text: string; icon: IconName }[] = [
      { path: '/cosechas', label: 'Cosechas', text: 'Lo recogido por cultivo y parcela', icon: 'harvest' },
      { path: '/almacen', label: 'Almacén', text: 'Existencias, movimientos y lotes', icon: 'stock' },
      ...(this.session.can('sales.view')
        ? [{ path: '/ventas', label: 'Ventas', text: 'Pedidos, cobros y clientes', icon: 'sales' as const }]
        : []),
      ...(this.session.can('costs.manage')
        ? [
            {
              path: '/costes',
              label: 'Costes',
              text: 'Compras, gastos y lo que cuesta cada parcela',
              icon: 'payments' as const,
            },
          ]
        : []),
      { path: '/empresa', label: 'Empresa', text: 'Datos y unidades', icon: 'company' },
    ];
    if (this.session.can('team.manage'))
      list.push({ path: '/equipo', label: 'Equipo', text: 'Personas y permisos', icon: 'team' });
    list.push({ path: '/cuenta', label: 'Mi cuenta', text: 'Tus datos y sesiones', icon: 'person' });
    return list;
  });
}
