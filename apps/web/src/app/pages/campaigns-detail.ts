import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { CampaignView, PlantingView } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { live } from '../core/records';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { CAMPAIGN_TABS, Tabs } from '../ui/tabs';
import { CampaignCard } from './campaign-card';
import { Editors } from './editors';
import { PageTitle } from '../shell/page-title';

/** Cada campaña con sus siembras y sus cifras. Aquí se editan, se cierran y se reabren. */
@Component({
  selector: 'mw-campaigns-detail',
  imports: [CampaignCard, Icon, PageTitle, Scene, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Campañas</h1>
      @if (canEdit()) {
        <button class="btn btn-primary" (click)="editors.campaign()">
          <mw-icon name="plus" />Nueva campaña
        </button>
      }
    </header>
    <mw-tabs label="Campañas" [tabs]="tabs" />
    @if (list.status() === 'error' || plantings.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar las campañas"
        action="Reintentar"
        (act)="list.reload(); plantings.reload()"
      />
    } @else if (!list.hasValue() || !plantings.hasValue() || !farm.data()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else {
      <ul class="grid gap-4 xl:grid-cols-2" aria-label="Lista de campañas">
        @for (c of list.value(); track c.id) {
          <li class="min-w-0"><mw-campaign-card [campaign]="c" [plantings]="of(c)" /></li>
        } @empty {
          <li class="panel p-5 xl:col-span-2">
            <mw-state
              title="Todavía no hay campañas"
              text="Agrupan las siembras de cada año agrícola y permiten compararlas."
              ><mw-scene name="plots"
            /></mw-state>
          </li>
        }
      </ul>
      @if (list.value().length) {
        <p class="text-ink-2 mt-3 max-w-prose text-sm">
          Las cifras son de todo lo hecho entre las fechas de cada campaña, también en los cultivos que duran
          varios años.
        </p>
      }
    }
  `,
})
export class CampaignsDetailPage {
  protected readonly farm = inject(Farm);
  protected readonly editors = inject(Editors);
  private readonly session = inject(Session);
  protected readonly tabs = CAMPAIGN_TABS;
  protected readonly canEdit = computed(() => this.session.can('field.edit'));
  protected readonly list = live<CampaignView[]>(() => '/api/v1/campaigns');
  protected readonly plantings = live<PlantingView[]>(() => '/api/v1/plantings');

  protected of(c: CampaignView) {
    return (this.plantings.value() ?? []).filter((p) => p.campaignId === c.id);
  }
}
