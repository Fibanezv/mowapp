import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Notices } from '../core/notices';
import { PageTitle } from '../shell/page-title';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Notice } from '../widgets/notice';

/** Todos los avisos: primero los que faltan por leer. El filtro va en la dirección. */
@Component({
  selector: 'mw-notices',
  imports: [Icon, Notice, PageTitle, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle="bell">Avisos</h1>
      @if (notices.unread().length) {
        <button class="btn btn-quiet" (click)="notices.mark(notices.unread())">
          <mw-icon name="check" [size]="18" />Marcar todos como leídos
        </button>
      }
    </header>
    @if (notices.list.hasValue()) {
      <div class="mb-4 flex flex-wrap gap-1" role="group" aria-label="Qué avisos ver">
        @for (f of filters(); track f.id) {
          <button
            class="rounded-plot min-h-11 px-3 font-medium"
            [class]="(ver() ?? '') === f.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
            [attr.aria-pressed]="(ver() ?? '') === f.id"
            (click)="show(f.id)"
          >
            {{ f.label }} <span class="ml-1 text-sm font-normal tabular-nums">{{ f.count }}</span>
          </button>
        }
      </div>
      @for (g of groups(); track g.title) {
        <section class="mb-6" [attr.aria-label]="g.title">
          <h2 class="title mb-2">
            {{ g.title }}
            <span class="text-ink-2 text-sm font-normal tabular-nums">{{ g.items.length }}</span>
          </h2>
          <ul class="panel overflow-hidden">
            @for (n of g.items; track n.id) {
              <li class="border-line border-b last:border-0">
                <mw-notice class="px-4 py-4 sm:px-5" [notice]="n" />
              </li>
            }
          </ul>
        </section>
      } @empty {
        <mw-state class="panel p-5" title="No hay avisos de este tipo" />
      }
      <p class="text-ink-2 text-sm">
        Los avisos de la empresa desaparecen solos cuando se resuelve lo que los causa.
      </p>
    } @else {
      <mw-state
        class="panel p-5"
        [kind]="notices.list.status() === 'error' ? 'error' : 'loading'"
        title="No se han podido cargar los avisos"
        action="Reintentar"
        (act)="notices.list.reload()"
      />
    }
  `,
})
export class NoticesPage {
  readonly ver = input<string>();
  protected readonly notices = inject(Notices);
  private readonly router = inject(Router);

  protected readonly filters = computed(() => {
    const all = this.notices.all();
    return [
      { id: '', label: 'Todos', items: all },
      { id: 'empresa', label: 'De la empresa', items: all.filter((n) => n.source === 'daily') },
      { id: 'mowapp', label: 'De Mowapp', items: all.filter((n) => n.source === 'system') },
    ].map((f) => ({ ...f, count: f.items.length }));
  });
  protected readonly groups = computed(() => {
    const items = (this.filters().find((f) => f.id === this.ver()) ?? this.filters()[0]!).items;
    return [
      { title: 'Sin leer', items: items.filter((n) => !n.read) },
      { title: 'Leídos', items: items.filter((n) => n.read) },
    ].filter((g) => g.items.length);
  });

  protected show(ver: string) {
    void this.router.navigate([], { queryParams: { ver: ver || null }, queryParamsHandling: 'merge' });
  }
}
