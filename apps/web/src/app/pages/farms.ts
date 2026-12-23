import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { FarmView } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { Editors } from './editors';

@Component({
  selector: 'mw-farms',
  imports: [Icon, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Fincas</h1>
      @if (canEdit()) {
        <button class="btn btn-primary" (click)="editors.farmForm()">
          <mw-icon name="plus" />Nueva finca
        </button>
      }
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />
    <section class="panel max-w-5xl" aria-label="Fincas">
      @if (list.status() === 'error') {
        <mw-state
          class="p-5"
          kind="error"
          title="No se ha podido cargar la lista"
          action="Reintentar"
          (act)="list.reload()"
        />
      } @else if (!list.hasValue()) {
        <mw-state class="p-5" kind="loading" />
      } @else {
        <ul>
          @for (r of list.value(); track r.id) {
            <li
              class="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3 last:border-0"
            >
              <div class="min-w-0 flex-1 basis-64 leading-snug">
                <p class="font-medium">{{ r.name }}</p>
                <p class="text-ink-2 text-sm">{{ detail(r) }}</p>
              </div>
              @if (canEdit()) {
                <div class="flex gap-2">
                  @if (archived()) {
                    <button
                      class="btn btn-quiet"
                      [attr.aria-label]="'Recuperar ' + r.name"
                      (click)="restore(r)"
                    >
                      Recuperar
                    </button>
                  } @else {
                    <button
                      class="btn btn-quiet"
                      [attr.aria-label]="'Editar ' + r.name"
                      (click)="editors.farmForm(r)"
                    >
                      Editar
                    </button>
                    <button
                      class="btn btn-quiet"
                      [attr.aria-label]="'Archivar ' + r.name"
                      (click)="archive(r)"
                    >
                      Archivar
                    </button>
                  }
                </div>
              }
            </li>
          } @empty {
            <li class="p-5">
              <mw-state
                [title]="archived() ? 'No hay nada archivado' : 'Todavía no hay fincas'"
                [text]="
                  archived()
                    ? ''
                    : 'Sirven para agrupar parcelas. Si solo tienes una explotación, no hacen falta.'
                "
              />
            </li>
          }
        </ul>
      }
    </section>
    <button class="btn btn-quiet mt-4" (click)="archived.set(!archived())">
      {{ archived() ? 'Volver a la lista' : 'Ver archivadas' }}
    </button>
  `,
})
export class FarmsPage {
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly records = inject(Records);
  private readonly session = inject(Session);
  protected readonly tabs = FIELD_TABS;
  protected readonly archived = signal(false);
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly list = live<FarmView[]>(() => `/api/v1/farms?archived=${this.archived()}`);

  protected archive(r: FarmView) {
    return this.records.archive(`/farms/${r.id}`, r.name);
  }
  protected restore(r: FarmView) {
    return this.records.run('POST', `/farms/${r.id}/restore`, `Recuperado: ${r.name}`);
  }
  protected detail(r: FarmView) {
    const plots = r.plots === 1 ? '1 parcela' : `${r.plots} parcelas`;
    return [r.location, plots, r.areaHa && this.farm.area(r.areaHa)].filter(Boolean).join(', ');
  }
}
