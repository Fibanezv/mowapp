import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Farm } from '../core/farm';
import { figures } from '../core/figures';
import { eur, todayIso } from '../core/format';
import { cents, within } from '../core/place';
import { lastYear } from '../core/series';
import { Session } from '../core/session';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { FarmCard } from '../widgets/farm-card';
import { Overview } from '../widgets/overview';
import { TaskCalendar } from '../widgets/task-calendar';
import { WeatherSource } from '../widgets/weather';

/** De un vistazo: cada finca y las tareas. Los gráficos y los filtros están en cada finca y sección. */
@Component({
  selector: 'mw-dashboard',
  imports: [FarmCard, Icon, Overview, RouterLink, Scene, State, TaskCalendar, WeatherSource],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="sr-only">Dashboard</h1>
    @if (farm.data()) {
      <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div class="grid min-w-0 gap-4">
          @if (farm.sites().length) {
            <mw-overview [figures]="year.shown()" />
          }
          @for (s of farm.sites(); track s.id) {
            <mw-farm-card [site]="s" [figures]="year.shown()" />
          } @empty {
            <mw-state
              class="panel p-5"
              title="Todavía no hay parcelas"
              text="Al añadir la primera verás aquí su finca, con el plano y el tiempo."
            >
              <mw-scene name="plots" />
              @if (session.can('field.edit')) {
                <a class="btn btn-primary mt-2" routerLink="/campo/parcelas/nueva"
                  ><mw-icon name="plus" />Nueva parcela</a
                >
              }
            </mw-state>
          }
          @if (year.failed()) {
            <p class="text-danger flex flex-wrap items-center gap-3 font-medium" role="alert">
              No se han podido cargar los totales.
              <button class="btn btn-quiet" (click)="year.retry()">Reintentar</button>
            </p>
          }
          @if (farm.sites().length) {
            <div class="text-ink-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
              <p>
                Trabajo, riego, cosecha y ventas de los últimos 12 meses.
                @if (others()) {
                  <a class="underline underline-offset-4" routerLink="/ventas"
                    >Ventas sin finca: {{ eur(others()) }}</a
                  >
                }
              </p>
              <mw-weather-source />
            </div>
          }
        </div>
        <mw-task-calendar />
      </div>
    } @else if (farm.board.status() === 'error') {
      <mw-state
        kind="error"
        title="No se ha podido cargar el panel"
        text="El servidor no responde."
        action="Reintentar"
        (act)="farm.board.reload()"
      />
    } @else {
      <mw-state kind="loading" />
    }
  `,
})
export class DashboardPage {
  protected readonly farm = inject(Farm);
  protected readonly session = inject(Session);
  protected readonly eur = eur;
  protected readonly year = figures(() => lastYear(todayIso()));
  /** Lo vendido que no es de ninguna parcela. */
  protected readonly others = computed(() => {
    const sales = this.year.shown()?.sales ?? [];
    return this.farm
      .sites()
      .reduce((rest, s) => rest - cents(within(sales, this.farm.placeOf(s))), cents(sales));
  });
}
