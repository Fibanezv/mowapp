import { Dialog } from '@angular/cdk/dialog';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  type MemberView,
  type Role,
  ROLE_HELP,
  ROLE_LABELS,
  ROLES,
  type TemporaryPassword,
} from '@mowapp/shared';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Confirm } from '../ui/confirm';
import { apiMessage } from '../ui/form';
import { Icon } from '../ui/icon';
import { Scene } from '../ui/scene';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';
import { MemberDialog, ROLE_OPTIONS } from './member-dialog';

@Component({
  selector: 'mw-team',
  imports: [Icon, RouterLink, Scene, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-5xl' },
  template: `
    <a
      routerLink="/mas"
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium md:hidden"
      ><mw-icon name="left" [size]="18" />Más</a
    >
    <header class="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 class="title text-2xl">Equipo</h1>
      <button class="btn btn-primary" (click)="add()"><mw-icon name="plus" />Añadir persona</button>
    </header>
    <section class="panel" aria-label="Personas">
      @if (members.status() === 'error') {
        <mw-state
          class="p-5"
          kind="error"
          title="No se ha podido cargar el equipo"
          action="Reintentar"
          (act)="members.reload()"
        />
      } @else if (!members.hasValue()) {
        <mw-state class="p-5" kind="loading" />
      } @else {
        <ul>
          @for (m of members.value(); track m.id) {
            <li
              class="border-line grid gap-3 border-b p-4 last:border-0 lg:grid-cols-[1fr_11rem_19rem] lg:items-center"
            >
              <div class="min-w-0" [class.opacity-65]="!m.active">
                <p class="font-medium">
                  {{ m.name }}
                  @if (m.self) {
                    <span class="text-ink-2 font-normal">(tú)</span>
                  }
                </p>
                <p class="text-ink-2 text-sm break-all">{{ m.email }}</p>
                @if (!m.active) {
                  <p class="text-sm font-medium">De baja, sin acceso</p>
                } @else if (m.pending) {
                  <p class="text-ink-2 text-sm">Todavía usa la contraseña temporal</p>
                }
              </div>
              @if (m.self) {
                <p class="lg:pl-3">{{ labels[m.role] }}</p>
              } @else {
                <div class="flex flex-wrap gap-2 lg:contents">
                  <select
                    class="field sm:max-lg:w-48"
                    [attr.aria-label]="'Función de ' + m.name"
                    [disabled]="!m.active || busy()"
                    (change)="changeRole(m, $event)"
                  >
                    @for (r of roles; track r.value) {
                      <option [value]="r.value" [selected]="r.value === m.role">{{ r.label }}</option>
                    }
                  </select>
                  <div class="flex flex-wrap gap-2 lg:justify-end">
                    @if (m.active) {
                      <button class="btn btn-quiet" [disabled]="busy()" (click)="reset(m)">
                        Nueva contraseña
                      </button>
                      <button class="btn btn-quiet" [disabled]="busy()" (click)="deactivate(m)">
                        Dar de baja
                      </button>
                    } @else {
                      <button class="btn btn-quiet" [disabled]="busy()" (click)="reactivate(m)">
                        Reactivar
                      </button>
                    }
                  </div>
                </div>
              }
            </li>
          }
          @if (members.value().length === 1) {
            <li class="p-5">
              <mw-state title="Solo estás tú" text="Añade a las personas que trabajan en la finca.">
                <mw-scene name="team" />
              </mw-state>
            </li>
          }
        </ul>
      }
    </section>
    <section class="mt-6" aria-labelledby="funciones">
      <h2 id="funciones" class="title mb-2">Qué puede hacer cada función</h2>
      <dl class="grid gap-x-8 gap-y-3 md:grid-cols-2">
        @for (r of all; track r) {
          <div>
            <dt class="font-medium">{{ labels[r] }}</dt>
            <dd class="text-ink-2 text-sm">{{ help[r] }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
})
export class TeamPage {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(Confirm);
  private readonly toasts = inject(Toasts);
  protected readonly members = httpResource<MemberView[]>(() => '/api/v1/team');
  protected readonly busy = signal(false);
  protected readonly roles = ROLE_OPTIONS;
  protected readonly all = ROLES;
  protected readonly labels = ROLE_LABELS;
  protected readonly help = ROLE_HELP;

  protected async add() {
    await firstValueFrom(this.open(null).closed);
    this.members.reload();
  }

  protected async changeRole(m: MemberView, event: Event) {
    const select = event.target as HTMLSelectElement;
    const role = select.value as Role;
    const ok =
      (await this.confirm.ask({
        title: `¿Cambiar la función de ${m.name}?`,
        text: `Pasará a ${ROLE_LABELS[role]}. ${ROLE_HELP[role]}`,
        action: 'Cambiar función',
      })) && (await this.run(this.http.patch(`/api/v1/team/${m.id}`, { role }), 'Función cambiada'));
    if (!ok) select.value = m.role;
  }

  protected async deactivate(m: MemberView) {
    const ok = await this.confirm.ask({
      title: `¿Dar de baja a ${m.name}?`,
      text: 'Dejará de poder entrar ahora mismo. Su trabajo registrado se conserva y puedes reactivar su acceso cuando quieras.',
      action: 'Dar de baja',
    });
    if (ok)
      await this.run(this.http.post(`/api/v1/team/${m.id}/deactivate`, {}), `${m.name} ya no tiene acceso`);
  }

  protected reactivate(m: MemberView) {
    return this.run(this.http.post(`/api/v1/team/${m.id}/reactivate`, {}), `${m.name} vuelve a tener acceso`);
  }

  protected async reset(m: MemberView) {
    const ok = await this.confirm.ask({
      title: `¿Crear otra contraseña para ${m.name}?`,
      text: 'La actual dejará de servir y se cerrarán sus sesiones. Te daremos una temporal para que se la pases.',
      action: 'Crear contraseña',
    });
    if (!ok) return;
    this.busy.set(true);
    try {
      const url = `/api/v1/team/${m.id}/reset-password`;
      const issued = await firstValueFrom(this.http.post<TemporaryPassword>(url, {}));
      this.open(issued);
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
    } finally {
      this.busy.set(false);
      this.members.reload();
    }
  }

  private open(data: TemporaryPassword | null) {
    return this.dialog.open<boolean>(MemberDialog, {
      data,
      ariaLabelledBy: 'member-title',
      disableClose: !!data,
    });
  }

  private async run(request: ReturnType<HttpClient['post']>, done: string): Promise<boolean> {
    this.busy.set(true);
    try {
      await firstValueFrom(request);
      this.toasts.show(done);
      return true;
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
      return false;
    } finally {
      this.busy.set(false);
      this.members.reload();
    }
  }
}
