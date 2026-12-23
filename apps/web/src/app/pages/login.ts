import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { loginInput } from '@mowapp/shared';
import { safeReturn } from '../core/return';
import { Session } from '../core/session';
import { EntryPlan } from '../ui/entry-plan';
import { Field, Form } from '../ui/form';

@Component({
  selector: 'mw-login',
  imports: [Field, EntryPlan],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-surface grid min-h-dvh lg:grid-cols-2' },
  template: `
    <div class="grid items-center px-6 py-10">
      <form
        class="mx-auto grid w-full max-w-sm gap-5"
        novalidate
        (submit)="form.submit($event, { email: email(), password: password() }, enter)"
      >
        <p class="title mb-5 flex items-center gap-2.5 text-xl">
          <img src="icon.svg" alt="" width="36" height="36" />Mowapp
        </p>
        <h1 class="title text-2xl">Iniciar sesión</h1>
        <mw-field
          label="Correo"
          type="email"
          autocomplete="username"
          [(value)]="email"
          [error]="form.error('email')"
        />
        <mw-field
          label="Contraseña"
          type="password"
          autocomplete="current-password"
          [(value)]="password"
          [error]="form.error('password')"
        />
        @if (form.problem()) {
          <p class="text-danger font-medium" role="alert">{{ form.problem() }}</p>
        }
        <button class="btn btn-primary" [disabled]="form.busy()">
          {{ form.busy() ? 'Entrando…' : 'Entrar' }}
        </button>
        <p class="text-ink-2 text-sm">
          ¿Has olvidado la contraseña? Pide una temporal a quien lleva la cuenta de tu empresa.
        </p>
      </form>
    </div>
    <mw-entry-plan class="hidden lg:block" />
  `,
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly volver = input<string>();
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly form = new Form(loginInput);
  protected readonly enter = async (data: { email: string; password: string }) => {
    await this.session.login(data);
    await this.router.navigateByUrl(safeReturn(this.volver()));
  };
}
