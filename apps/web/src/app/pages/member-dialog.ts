import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  type MemberInput,
  memberInput,
  type Role,
  ROLE_HELP,
  ROLE_LABELS,
  ROLES,
  type TemporaryPassword,
} from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { Field, Form } from '../ui/form';

export const ROLE_OPTIONS = ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }));

/** Alta de una persona. Con `issued` solo muestra la contraseña temporal ya creada. */
@Component({
  selector: 'mw-member-dialog',
  imports: [Field],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-surface rounded-plot block max-h-[90dvh] w-lg max-w-[calc(100vw-2rem)] overflow-auto p-6',
  },
  template: `
    @if (issued(); as r) {
      <h2 id="member-title" class="title text-lg">Contraseña temporal de {{ r.member.name }}</h2>
      <p class="text-ink-2 mt-2">
        Pásasela por un medio seguro. No se podrá volver a ver, y al entrar tendrá que cambiarla.
      </p>
      <div class="bg-sunken rounded-plot my-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <code class="text-lg break-all select-all">{{ r.temporaryPassword }}</code>
        <button class="btn btn-quiet" (click)="copy(r.temporaryPassword)">
          {{ copied() ? 'Copiada' : 'Copiar' }}
        </button>
      </div>
      <div class="flex justify-end">
        <button class="btn btn-primary" (click)="ref.close(true)">Hecho</button>
      </div>
    } @else {
      <h2 id="member-title" class="title mb-4 text-lg">Añadir persona</h2>
      <form
        class="grid gap-4"
        novalidate
        (submit)="form.submit($event, { name: name(), email: email(), role: role() }, create)"
      >
        <mw-field label="Nombre" [(value)]="name" [error]="form.error('name')" />
        <mw-field label="Correo" type="email" [(value)]="email" [error]="form.error('email')" />
        <mw-field
          label="Función"
          [options]="roles"
          [(value)]="role"
          [hint]="help()"
          [error]="form.error('role')"
        />
        @if (form.problem()) {
          <p class="text-danger font-medium" role="alert">{{ form.problem() }}</p>
        }
        <div class="mt-2 flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-quiet" (click)="ref.close(false)">Cancelar</button>
          <button class="btn btn-primary" [disabled]="form.busy()">Añadir</button>
        </div>
      </form>
    }
  `,
})
export class MemberDialog {
  private readonly http = inject(HttpClient);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly issued = signal(inject<TemporaryPassword | null>(DIALOG_DATA));
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly role = signal<string>('worker');
  protected readonly roles = ROLE_OPTIONS;
  protected readonly help = computed(() => ROLE_HELP[this.role() as Role]);
  protected readonly copied = signal(false);
  protected readonly form = new Form(memberInput);
  protected readonly create = async (data: MemberInput) => {
    this.issued.set(await firstValueFrom(this.http.post<TemporaryPassword>('/api/v1/team', data)));
    // Un clic fuera perdería la contraseña: hay que cerrarlo con el botón.
    this.ref.disableClose = true;
  };

  protected async copy(text: string) {
    await navigator.clipboard.writeText(text).then(
      () => this.copied.set(true),
      () => this.copied.set(false),
    );
  }
}
