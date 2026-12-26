import { Dialog } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { type MemberView, type Role, ROLE_HELP, ROLE_LABELS, type TemporaryPassword } from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { Records } from '../core/records';
import { Confirm } from '../ui/confirm';
import { apiMessage } from '../ui/form';
import { Toasts } from '../ui/toasts';
import { MemberDialog } from './member-dialog';

/** Altas, bajas, funciones y contraseñas, iguales en la lista y en la ficha de cada persona. */
@Injectable({ providedIn: 'root' })
export class TeamActions {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(Confirm);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  readonly busy = signal(false);

  async add() {
    await firstValueFrom(this.open(null).closed);
    this.refresh();
  }

  async changeRole(m: MemberView, event: Event) {
    const select = event.target as HTMLSelectElement;
    const role = select.value as Role;
    const ok =
      (await this.confirm.ask({
        title: `¿Cambiar la función de ${m.name}?`,
        text: `Pasará a ${ROLE_LABELS[role]}. ${ROLE_HELP[role]}`,
        action: 'Cambiar función',
      })) && (await this.run('PATCH', `/team/${m.id}`, 'Función cambiada', { role }));
    if (!ok) select.value = m.role;
  }

  async deactivate(m: MemberView) {
    const ok = await this.confirm.ask({
      title: `¿Dar de baja a ${m.name}?`,
      text: 'Dejará de poder entrar ahora mismo. Su trabajo registrado se conserva y puedes reactivar su acceso cuando quieras.',
      action: 'Dar de baja',
    });
    if (ok) await this.run('POST', `/team/${m.id}/deactivate`, `${m.name} ya no tiene acceso`);
  }

  reactivate(m: MemberView) {
    return this.run('POST', `/team/${m.id}/reactivate`, `${m.name} vuelve a tener acceso`);
  }

  async reset(m: MemberView) {
    const ok = await this.confirm.ask({
      title: `¿Crear otra contraseña para ${m.name}?`,
      text: 'La actual dejará de servir y se cerrarán sus sesiones. Te daremos una temporal para que se la pases.',
      action: 'Crear contraseña',
    });
    if (!ok) return;
    this.busy.set(true);
    try {
      const url = `/api/v1/team/${m.id}/reset-password`;
      this.open(await firstValueFrom(this.http.post<TemporaryPassword>(url, {})));
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
    } finally {
      this.busy.set(false);
      this.refresh();
    }
  }

  private open(data: TemporaryPassword | null) {
    return this.dialog.open<boolean>(MemberDialog, {
      data,
      ariaLabelledBy: 'member-title',
      disableClose: !!data,
    });
  }
  private async run(method: 'POST' | 'PATCH', path: string, done: string, body: unknown = {}) {
    this.busy.set(true);
    const ok = await this.records.run(method, path, done, body);
    if (!ok) this.refresh();
    this.busy.set(false);
    return ok;
  }
  private refresh() {
    this.records.changes.update((n) => n + 1);
  }
}
