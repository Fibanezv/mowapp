import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

interface ConfirmData {
  title: string;
  text: string;
  action: string;
}

@Component({
  selector: 'mw-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-surface rounded-plot block w-md max-w-[calc(100vw-2rem)] p-6' },
  template: `
    <h2 id="confirm-title" class="title text-lg">{{ data.title }}</h2>
    <p class="text-ink-2 mt-2">{{ data.text }}</p>
    <div class="mt-6 flex flex-wrap justify-end gap-2">
      <button class="btn btn-quiet" (click)="ref.close(false)">Cancelar</button>
      <button class="btn btn-primary" (click)="ref.close(true)">{{ data.action }}</button>
    </div>
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

@Injectable({ providedIn: 'root' })
export class Confirm {
  private readonly dialog = inject(Dialog);

  async ask(data: ConfirmData): Promise<boolean> {
    const ref = this.dialog.open<boolean>(ConfirmDialog, {
      data,
      role: 'alertdialog',
      ariaLabelledBy: 'confirm-title',
    });
    return (await firstValueFrom(ref.closed)) ?? false;
  }
}
