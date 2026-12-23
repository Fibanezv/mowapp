import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { type CampaignView, PLANTING_LABELS, type PlantingView } from '@mowapp/shared';
import { longDate } from '../core/format';
import { live, Records } from '../core/records';
import { Session } from '../core/session';
import { Confirm } from '../ui/confirm';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { FIELD_TABS, Tabs } from '../ui/tabs';
import { Editors } from './editors';

@Component({
  selector: 'mw-campaigns',
  imports: [Icon, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Campañas</h1>
      @if (canEdit()) {
        <button class="btn btn-primary" (click)="editors.campaign()">
          <mw-icon name="plus" />Nueva campaña
        </button>
      }
    </header>
    <mw-tabs label="Campo" [tabs]="tabs" />
    <section class="panel max-w-5xl" aria-label="Campañas">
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
          @for (c of list.value(); track c.id) {
            <li class="border-line border-b px-5 py-3 last:border-0">
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div class="min-w-0 flex-1 basis-64 leading-snug">
                  <p class="font-medium">
                    {{ c.name }}
                    @if (c.closed) {
                      <span class="text-ink-2 font-normal">(cerrada)</span>
                    }
                  </p>
                  <p class="text-ink-2 text-sm">{{ dates(c) }}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                  @if (c.plantings) {
                    <button
                      class="btn btn-quiet"
                      [attr.aria-expanded]="open() === c.id"
                      [attr.aria-label]="'Cultivos de ' + c.name"
                      (click)="open.set(open() === c.id ? '' : c.id)"
                    >
                      Cultivos ({{ c.plantings }})
                    </button>
                  }
                  @if (canEdit() && !c.closed) {
                    <button
                      class="btn btn-quiet"
                      [attr.aria-label]="'Editar ' + c.name"
                      (click)="editors.campaign(c)"
                    >
                      Editar
                    </button>
                    <button class="btn btn-quiet" [attr.aria-label]="'Cerrar ' + c.name" (click)="close(c)">
                      Cerrar
                    </button>
                  }
                  @if (c.closed && session.can('campaign.reopen')) {
                    <button class="btn btn-quiet" [attr.aria-label]="'Reabrir ' + c.name" (click)="reopen(c)">
                      Reabrir
                    </button>
                  }
                </div>
              </div>
              @if (open() === c.id) {
                @if (plantings.hasValue()) {
                  <ul class="mt-2 text-sm">
                    @for (p of plantings.value(); track p.id) {
                      <li class="border-line grid grid-cols-[1fr_1fr_auto] gap-3 border-t py-2">
                        <span class="font-medium">{{ p.plotName }}</span>
                        <span>{{ p.crop }}{{ p.variety ? ', ' + p.variety : '' }}</span>
                        <span class="text-ink-2">{{ labels[p.status] }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <mw-state class="mt-3" kind="loading" />
                }
              }
            </li>
          } @empty {
            <li class="p-5">
              <mw-state
                title="Todavía no hay campañas"
                text="Agrupan las siembras de cada año agrícola y permiten compararlas."
              />
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class CampaignsPage {
  protected readonly editors = inject(Editors);
  protected readonly session = inject(Session);
  private readonly records = inject(Records);
  private readonly confirm = inject(Confirm);
  protected readonly tabs = FIELD_TABS;
  protected readonly labels = PLANTING_LABELS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly list = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly open = signal('');
  protected readonly plantings = live<PlantingView[]>(() =>
    this.open() ? `/api/v1/plantings?campaignId=${this.open()}` : undefined,
  );

  protected dates(c: CampaignView) {
    if (c.startDate && c.endDate) return `Del ${longDate(c.startDate)} al ${longDate(c.endDate)}`;
    if (c.startDate) return `Desde el ${longDate(c.startDate)}`;
    return c.endDate ? `Hasta el ${longDate(c.endDate)}` : 'Sin fechas';
  }
  protected async close(c: CampaignView) {
    const ok = await this.confirm.ask({
      title: `¿Cerrar ${c.name}?`,
      text: 'Sus cultivos y labores se podrán consultar, pero no cambiar. Solo un propietario puede reabrirla.',
      action: 'Cerrar campaña',
    });
    if (ok) await this.records.run('POST', `/campaigns/${c.id}/close`, 'Campaña cerrada');
  }
  protected reopen(c: CampaignView) {
    return this.records.run('POST', `/campaigns/${c.id}/reopen`, 'Campaña reabierta');
  }
}
