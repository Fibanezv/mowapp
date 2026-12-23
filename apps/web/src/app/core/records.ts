import { HttpClient, httpResource, type HttpResourceRequest } from '@angular/common/http';
import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Confirm } from '../ui/confirm';
import { apiMessage } from '../ui/form';
import { Toasts } from '../ui/toasts';

type Method = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Lee y guarda fichas. Tras cada cambio, las listas creadas con `live` se vuelven a pedir. */
@Injectable({ providedIn: 'root' })
export class Records {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  readonly changes = signal(0);

  get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(`/api/v1${path}`));
  }

  async send<T>(method: Method, path: string, body: unknown = {}): Promise<T> {
    const saved = await firstValueFrom(this.http.request<T>(method, `/api/v1${path}`, { body }));
    this.changes.update((n) => n + 1);
    return saved;
  }

  /** Para botones: avisa del resultado y devuelve si ha ido bien. */
  async run(method: Method, path: string, done: string, body: unknown = {}): Promise<boolean> {
    try {
      await this.send(method, path, body);
      this.toasts.show(done);
      return true;
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
      return false;
    }
  }

  async remove(path: string, name: string): Promise<boolean> {
    const ok = await this.confirm.ask({
      title: `¿Eliminar ${name}?`,
      text: 'No se podrá recuperar.',
      action: 'Eliminar',
    });
    return ok && this.run('DELETE', path, 'Eliminado');
  }

  /** Archivar se puede deshacer desde el propio aviso. */
  async archive(path: string, name: string) {
    try {
      await this.send('POST', `${path}/archive`);
      this.toasts.show(`Archivado: ${name}`, 'ok', {
        label: 'Deshacer',
        run: () => void this.run('POST', `${path}/restore`, `Recuperado: ${name}`),
      });
      return true;
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
      return false;
    }
  }
}

/** Consulta que se actualiza sola cuando se guarda algo, sin dejar de mostrar lo anterior. */
export function live<T>(request: () => string | HttpResourceRequest | undefined) {
  const records = inject(Records);
  const resource = httpResource<T>(() => {
    const wanted = request();
    return typeof wanted === 'string' ? { url: wanted } : wanted;
  });
  let seen = records.changes();
  effect(() => {
    const now = records.changes();
    const status = resource.status();
    // Mientras carga, `reload` no hace nada: se espera a que termine, porque puede traer lo de antes.
    if (now === seen || status === 'loading') return;
    if (status !== 'idle') untracked(() => resource.reload());
    seen = now;
  });
  return resource;
}
