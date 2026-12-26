import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import type { NoticeView } from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { apiMessage } from '../ui/form';
import { Toasts } from '../ui/toasts';
import { live } from './records';
import { Session } from './session';

/** Avisos de quien ha entrado. Los comparten la campana y su página. */
@Injectable({ providedIn: 'root' })
export class Notices {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  readonly list = live<NoticeView[]>(() => (this.session.ready() ? '/api/v1/notices' : undefined));
  readonly all = computed(() => (this.list.hasValue() ? this.list.value() : []));
  /** Los que piden hacer algo. */
  readonly pending = computed(() => this.all().filter((n) => n.state === 'pending'));
  readonly unread = computed(() => this.all().filter((n) => !n.read));

  constructor() {
    // Al volver a la pestaña puede haber avisos nuevos.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.list.status() === 'resolved') this.list.reload();
    });
  }

  /** Se ve al momento y se deshace si el servidor no lo acepta. */
  async mark(notices: NoticeView[], read = true) {
    const ids = notices.filter((n) => n.read !== read).map((n) => n.id);
    if (!ids.length) return;
    this.set(ids, read);
    try {
      await firstValueFrom(this.http.post('/api/v1/notices/read', { ids, read }));
    } catch (error) {
      this.set(ids, !read);
      this.toasts.show(apiMessage(error), 'error');
    }
  }
  private set(ids: string[], read: boolean) {
    this.list.update((all) => all?.map((n) => (ids.includes(n.id) ? { ...n, read } : n)));
  }
}
