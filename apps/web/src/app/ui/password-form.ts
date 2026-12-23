import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { type PasswordInput, passwordInput } from '@mowapp/shared';
import { Session } from '../core/session';
import { Field, Form } from './form';

@Component({
  selector: 'mw-password-form',
  imports: [Field],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<form
    class="grid gap-4"
    novalidate
    (submit)="form.submit($event, { current: current(), next: next() }, save)"
  >
    <mw-field
      type="password"
      autocomplete="current-password"
      [label]="currentLabel()"
      [(value)]="current"
      [error]="form.error('current')"
    />
    <mw-field
      label="Contraseña nueva"
      type="password"
      autocomplete="new-password"
      hint="Al menos 12 caracteres."
      [(value)]="next"
      [error]="form.error('next')"
    />
    @if (form.problem()) {
      <p class="text-danger font-medium" role="alert">{{ form.problem() }}</p>
    }
    <button class="btn btn-primary justify-self-start" [disabled]="form.busy()">Cambiar contraseña</button>
  </form>`,
})
export class PasswordForm {
  private readonly session = inject(Session);
  readonly currentLabel = input('Contraseña actual');
  readonly changed = output();
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly form = new Form(passwordInput);
  protected readonly save = async (data: PasswordInput) => {
    await this.session.changePassword(data);
    this.current.set('');
    this.next.set('');
    this.changed.emit();
  };
}
