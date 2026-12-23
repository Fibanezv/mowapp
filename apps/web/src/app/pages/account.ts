import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type DeviceView,
  type ProfileInput,
  profileInput,
  ROLE_LABELS,
  type SessionView,
} from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { longDate, todayIso } from '../core/format';
import { Session } from '../core/session';
import { apiMessage, Field, Form } from '../ui/form';
import { Icon } from '../ui/icon';
import { PasswordForm } from '../ui/password-form';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';

const time = new Intl.DateTimeFormat('es-ES', { hour: 'numeric', minute: '2-digit' });

@Component({
  selector: 'mw-account',
  imports: [Field, Icon, PasswordForm, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-5xl' },
  template: `
    <header class="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="title text-2xl">Mi cuenta</h1>
        <p class="text-ink-2">{{ role() }} en {{ session.view()?.organization?.name }}</p>
      </div>
      <button class="btn btn-quiet" (click)="logout()"><mw-icon name="exit" />Cerrar sesión</button>
    </header>
    <nav class="mb-4 grid gap-2 md:hidden" aria-label="Más secciones">
      <a routerLink="/empresa" class="panel flex min-h-13 items-center gap-3 px-4 font-medium"
        ><mw-icon name="company" />Empresa<mw-icon class="ml-auto" name="right"
      /></a>
      @if (session.can('team.manage')) {
        <a routerLink="/equipo" class="panel flex min-h-13 items-center gap-3 px-4 font-medium"
          ><mw-icon name="team" />Equipo<mw-icon class="ml-auto" name="right"
        /></a>
      }
    </nav>
    <div class="grid items-start gap-4 lg:grid-cols-2">
      <section class="panel p-5" aria-labelledby="datos">
        <h2 id="datos" class="title mb-4">Datos personales</h2>
        <form class="grid gap-4" novalidate (submit)="submit($event)">
          <mw-field label="Nombre" autocomplete="name" [(value)]="name" [error]="form.error('name')" />
          <mw-field
            label="Correo"
            type="email"
            autocomplete="email"
            hint="Es el que usas para entrar."
            [(value)]="email"
            [error]="form.error('email')"
          />
          @if (emailChanged()) {
            <mw-field
              label="Contraseña actual"
              type="password"
              autocomplete="current-password"
              hint="La pedimos para cambiar el correo."
              [(value)]="password"
              [error]="form.error('password')"
            />
          }
          @if (form.problem()) {
            <p class="text-danger font-medium" role="alert">{{ form.problem() }}</p>
          }
          <button class="btn btn-primary justify-self-start" [disabled]="form.busy()">Guardar</button>
        </form>
      </section>
      <section class="panel p-5" aria-labelledby="clave">
        <h2 id="clave" class="title mb-4">Contraseña</h2>
        <mw-password-form (changed)="passwordChanged()" />
      </section>
      <section class="panel p-5 lg:col-span-2" aria-labelledby="sesiones">
        <div class="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <h2 id="sesiones" class="title">Sesiones abiertas</h2>
          @if (list().length > 1) {
            <button class="btn btn-quiet" (click)="close()">Cerrar las demás</button>
          }
        </div>
        @if (devices.status() === 'error') {
          <mw-state
            kind="error"
            title="No se han podido cargar las sesiones"
            action="Reintentar"
            (act)="devices.reload()"
          />
        } @else if (!list().length) {
          <mw-state kind="loading" />
        }
        <ul>
          @for (d of visible(); track d.id) {
            <li class="border-line flex min-h-16 items-center justify-between gap-3 border-t py-2">
              <div>
                <p class="font-medium">{{ d.device }}</p>
                <p class="text-ink-2 text-sm">
                  {{ d.current ? 'Este dispositivo' : 'Última actividad: ' + when(d.lastSeenAt) }}
                </p>
              </div>
              @if (!d.current) {
                <button
                  class="btn btn-quiet"
                  [attr.aria-label]="'Cerrar sesión de ' + d.device"
                  (click)="close(d.id)"
                >
                  Cerrar
                </button>
              }
            </li>
          }
        </ul>
        @if (visible().length < list().length) {
          <button class="btn btn-quiet mt-2" (click)="all.set(true)">Ver las {{ list().length }}</button>
        }
      </section>
    </div>
  `,
})
export class AccountPage {
  protected readonly session = inject(Session);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  protected readonly role = computed(() => ROLE_LABELS[this.session.view()?.role ?? 'viewer']);
  protected readonly name = signal(this.session.view()?.user.name ?? '');
  protected readonly email = signal(this.session.view()?.user.email ?? '');
  protected readonly password = signal('');
  protected readonly emailChanged = computed(
    () => this.email().trim().toLowerCase() !== this.session.view()?.user.email,
  );
  protected readonly form = new Form(profileInput);
  protected readonly devices = httpResource<DeviceView[]>(() => '/api/v1/profile/sessions');
  protected readonly list = computed(() => (this.devices.hasValue() ? this.devices.value() : []));

  protected readonly all = signal(false);
  /** Llegan ordenadas por uso; la de este dispositivo va siempre primero. */
  protected readonly visible = computed(() => {
    const sorted = [...this.list()].sort((a, b) => Number(b.current) - Number(a.current));
    return this.all() ? sorted : sorted.slice(0, 5);
  });

  protected submit(event: Event) {
    const values = { name: this.name(), email: this.email(), password: this.password() };
    return this.form.submit(event, values, async (data: ProfileInput) => {
      this.session.set(await firstValueFrom(this.http.patch<SessionView>('/api/v1/profile', data)));
      this.password.set('');
      this.toasts.show('Datos guardados');
    });
  }
  protected passwordChanged() {
    this.toasts.show('Contraseña cambiada. Se han cerrado las demás sesiones.');
    this.devices.reload();
  }
  protected async close(id?: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/v1/profile/sessions${id ? `/${id}` : ''}`));
      this.toasts.show('Sesión cerrada');
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
    }
    this.devices.reload();
  }
  protected async logout() {
    try {
      await this.session.logout();
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
    }
  }
  protected when(iso: string) {
    const date = new Date(iso);
    const day = todayIso(date);
    return `${day === todayIso() ? 'hoy' : longDate(day)}, ${time.format(date)}`;
  }
}
