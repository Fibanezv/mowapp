import { inject, Injectable } from '@angular/core';
import type { CampaignView } from '@mowapp/shared';
import { Records } from '../core/records';
import { Confirm } from '../ui/confirm';

/** Cerrar y reabrir una campaña. */
@Injectable({ providedIn: 'root' })
export class CampaignActions {
  private readonly records = inject(Records);
  private readonly confirm = inject(Confirm);

  async close(c: CampaignView) {
    const ok = await this.confirm.ask({
      title: `¿Cerrar ${c.name}?`,
      text: 'Sus cultivos y labores se podrán consultar, pero no cambiar. Solo un propietario puede reabrirla.',
      action: 'Cerrar campaña',
    });
    if (ok) await this.records.run('POST', `/campaigns/${c.id}/close`, 'Campaña cerrada');
  }
  reopen(c: CampaignView) {
    return this.records.run('POST', `/campaigns/${c.id}/reopen`, 'Campaña reabierta');
  }
}
