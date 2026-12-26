import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CampaignView, PlantingView } from '@mowapp/shared';
import { datesOf, sown } from '../core/campaigns';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, num } from '../core/format';
import { cents } from '../core/place';
import { readPeriod } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { CropStrip } from '../widgets/crop-strip';
import { CampaignActions } from './campaign-actions';
import { CampaignProgress } from './campaign-progress';
import { Editors } from './editors';

/** Una campaña con sus siembras y sus cifras. */
@Component({
  selector: 'mw-campaign-card',
  imports: [CampaignProgress, CropStrip, Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'panel flex h-full min-w-0 flex-col p-4 sm:p-5' },
  template: `
    <h2 class="title text-lg">
      <a
        class="-my-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
        [routerLink]="['/campo/campanas', campaign().id]"
        >{{ campaign().name }}<mw-icon name="right" [size]="18"
      /></a>
    </h2>
    <p class="text-ink-2 mb-3 text-sm">{{ dates() }}</p>
    <mw-campaign-progress [campaign]="campaign()" />
    <div class="mt-5">
      @if (crops().length) {
        <mw-crop-strip [crops]="crops()" />
      } @else {
        <p class="text-ink-2">Sin siembras anotadas.</p>
      }
    </div>
    @if (facts().length) {
      <dl class="my-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        @for (f of facts(); track f.label) {
          <div>
            <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
            <dd class="figure text-lg whitespace-nowrap">{{ f.text }}</dd>
          </div>
        }
      </dl>
    } @else {
      <p class="text-ink-2 my-5 text-sm">
        {{
          data.failed()
            ? 'No se han podido cargar sus cifras.'
            : period()
              ? 'Cargando sus cifras…'
              : 'Para ver sus cifras necesita las dos fechas, con dos años como mucho.'
        }}
      </p>
    }
    <div class="mt-auto flex flex-wrap gap-2">
      @if (session.can('field.edit') && !campaign().closed) {
        <button
          class="btn btn-edit"
          [attr.aria-label]="'Editar ' + campaign().name"
          (click)="editors.campaign(campaign())"
        >
          <mw-icon name="edit" [size]="18" />Editar
        </button>
        <button
          class="btn btn-quiet"
          [attr.aria-label]="'Cerrar ' + campaign().name"
          (click)="actions.close(campaign())"
        >
          Cerrar
        </button>
      }
      @if (campaign().closed && session.can('campaign.reopen')) {
        <button
          class="btn btn-quiet"
          [attr.aria-label]="'Reabrir ' + campaign().name"
          (click)="actions.reopen(campaign())"
        >
          <mw-icon name="undo" [size]="18" />Reabrir
        </button>
      }
    </div>
  `,
})
export class CampaignCard {
  readonly campaign = input.required<CampaignView>();
  /** Solo las suyas. */
  readonly plantings = input.required<PlantingView[]>();
  protected readonly editors = inject(Editors);
  protected readonly actions = inject(CampaignActions);
  protected readonly session = inject(Session);
  private readonly farm = inject(Farm);

  protected readonly dates = computed(() => datesOf(this.campaign()));
  protected readonly crops = computed(() => sown(this.plantings(), this.farm.plots()));
  protected readonly period = computed(() => readPeriod(this.campaign().startDate, this.campaign().endDate));
  protected readonly data = figures(() => this.period());
  protected readonly facts = computed(() => {
    const shown = this.period() && this.data.shown();
    if (!shown) return [];
    const { work, sales, costs } = shown;
    const sum = (key: 'minutes' | 'liters' | 'harvestKg') => work.reduce((s, w) => s + w[key], 0);
    const write = (n: number, unit: string) => (n ? `${num(n, 0)} ${unit}` : '–');
    const spent = (costs ?? []).reduce((s, c) => s + c.cents, 0);
    return [
      { label: 'Cosecha', text: write(sum('harvestKg'), 'kg') },
      { label: 'Trabajo', text: write(sum('minutes') / 60, 'h') },
      { label: 'Riego', text: write(sum('liters') / 1000, 'm³') },
      ...(sales ? [{ label: 'Ventas', text: eur(cents(sales)) }] : []),
      ...(costs ? [{ label: 'Costes', text: eur(spent) }] : []),
      ...(sales && costs ? [{ label: 'Resultado', text: eur(cents(sales) - spent) }] : []),
    ];
  });
}
