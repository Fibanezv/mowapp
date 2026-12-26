import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import type { NoticeView } from '@mowapp/shared';
import { inNoticePlace, NOTICE_GROUPS, NOTICE_PLACES } from '../core/notice-places';
import { Notices } from '../core/notices';
import { PageTitle } from '../shell/page-title';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Notice } from '../widgets/notice';

/** Todos los avisos, por secciones. Los filtros van en la dirección. */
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
      <div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div class="flex flex-wrap gap-1" role="group" aria-label="Qué avisos ver">
          @for (f of filters(); track f.id) {
            <button
              class="rounded-plot min-h-11 px-3 font-medium"
              [class]="(ver() ?? '') === f.id ? 'bg-primary text-on-primary' : 'panel hover:bg-sunken'"
              [attr.aria-pressed]="(ver() ?? '') === f.id"
              (click)="go({ ver: f.id })"
            >
              {{ f.label }} <span class="ml-1 text-sm font-normal tabular-nums">{{ f.items.length }}</span>
            </button>
          }
        </div>
        <label class="flex items-center gap-2 max-sm:w-full">
          <span class="text-ink-2 text-sm">Sección</span>
          <select
            class="field max-sm:flex-1 sm:w-52"
            [value]="seccion() ?? ''"
            (change)="go({ seccion: $any($event.target).value })"
          >
            <option value="">Todas</option>
            @for (p of places(); track p.id) {
              <option [value]="p.id" [selected]="p.id === seccion()">{{ p.label }}</option>
            }
          </select>
        </label>
      </div>
      <div class="grid gap-6">
        @for (g of groups(); track g.id) {
          <section [attr.aria-label]="g.label">
            <h2 class="title mb-2 flex items-center gap-2">
              <mw-icon class="text-ink-2" [name]="g.icon" [size]="20" />{{ g.label }}
              <span class="text-ink-2 text-sm font-normal tabular-nums">{{ g.items.length }}</span>
            </h2>
            <ul class="panel overflow-hidden">
              @for (n of g.items; track n.id) {
                <li class="border-line border-b last:border-0">
                  <mw-notice class="px-4 py-3 sm:px-5" [notice]="n" />
                </li>
              }
            </ul>
          </section>
        } @empty {
          <mw-state class="panel p-5" title="No hay avisos con estos filtros" />
        }
      </div>
      <p class="text-ink-2 mt-4 text-sm">
        Un aviso pendiente pasa solo a completado cuando se resuelve, y se guarda dos semanas.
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
  readonly seccion = input<string>();
  protected readonly notices = inject(Notices);
  private readonly router = inject(Router);

  /** Las que tienen algún aviso, y la elegida aunque ya no le quede ninguno. */
  protected readonly places = computed(() =>
    NOTICE_PLACES.filter(
      (p) => p.id === this.seccion() || this.notices.all().some((n) => inNoticePlace(n, p)),
    ),
  );
  private readonly here = computed(() => {
    const place = NOTICE_PLACES.find((p) => p.id === this.seccion());
    return place ? this.notices.all().filter((n) => inNoticePlace(n, place)) : this.notices.all();
  });
  protected readonly filters = computed(() => {
    const all = this.here();
    return [
      { id: '', label: 'Todos', items: all },
      { id: 'pendientes', label: 'Pendientes', items: all.filter((n) => n.state === 'pending') },
      { id: 'completados', label: 'Completados', items: all.filter((n) => n.state === 'done') },
      { id: 'informativos', label: 'Informativos', items: all.filter((n) => !n.state) },
    ];
  });
  /** Por secciones: primero lo que falta por hacer y al final lo completado. */
  protected readonly groups = computed(() => {
    const items = (this.filters().find((f) => f.id === this.ver()) ?? this.filters()[0]!).items;
    const order = (n: NoticeView) => (n.state === 'done' ? 3 : !n.state ? 2 : n.urgent ? 0 : 1);
    return NOTICE_GROUPS.map((p) => ({
      ...p,
      items: items.filter((n) => inNoticePlace(n, p)).sort((a, b) => order(a) - order(b)),
    })).filter((g) => g.items.length);
  });

  protected go(filter: { ver?: string; seccion?: string }) {
    const queryParams = Object.fromEntries(Object.entries(filter).map(([key, v]) => [key, v || null]));
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge' });
  }
}
