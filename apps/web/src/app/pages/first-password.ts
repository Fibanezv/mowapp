import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '../core/session';
import { PasswordForm } from '../ui/password-form';

@Component({
  selector: 'mw-first-password',
  imports: [PasswordForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-h-dvh place-items-center p-4' },
  template: `<section class="panel w-full max-w-md p-6 md:p-8">
    <p class="title mb-6 flex items-center gap-2.5 text-lg">
      <img src="icon.svg" alt="" width="28" height="28" />Mowapp
    </p>
    <h1 class="title text-2xl">Elige tu contraseña</h1>
    <p class="text-ink-2 mt-2 mb-6">
      Has entrado con una contraseña temporal. Cámbiala por una que solo conozcas tú.
    </p>
    <mw-password-form currentLabel="Contraseña temporal" (changed)="router.navigate(['/'])" />
    <button class="mt-4 min-h-11 font-semibold underline underline-offset-4" (click)="session.logout()">
      Cerrar sesión
    </button>
  </section>`,
})
export class FirstPasswordPage {
  protected readonly router = inject(Router);
  protected readonly session = inject(Session);
}
