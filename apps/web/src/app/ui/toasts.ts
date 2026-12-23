import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';
import { Icon } from './icon';

interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'error';
  action?: { label: string; run: () => void } | undefined;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly list = signal<Toast[]>([]);
  private id = 0;

  show(text: string, tone: Toast['tone'] = 'ok', action?: Toast['action']) {
    const toast = { id: ++this.id, text, tone, action };
    this.list.update((l) => [...l.slice(-2), toast]);
    setTimeout(() => this.dismiss(toast.id), tone === 'error' ? 9000 : 6000);
  }
  dismiss(id: number) {
    this.list.update((l) => l.filter((t) => t.id !== id));
  }
}

@Component({
  selector: 'mw-toasts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-none fixed inset-x-4 bottom-24 z-[1100] flex flex-col items-center gap-2 md:bottom-6',
    role: 'status',
    'aria-live': 'polite',
  },
  styles: `
    .toast {
      animation: rise 0.28s cubic-bezier(0.2, 0.9, 0.3, 1.2);
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(16px);
      }
    }
  `,
  template: `@for (t of toasts.list(); track t.id) {
    <div
      class="toast bg-primary text-on-primary rounded-plot pointer-events-auto flex min-h-12 max-w-lg items-center gap-3 pl-4"
    >
      <mw-icon [name]="t.tone === 'ok' ? 'check' : 'alert'" />
      <span class="py-3">{{ t.text }}</span>
      @if (t.action; as action) {
        <button
          class="min-h-11 px-2 font-bold underline underline-offset-4"
          (click)="action.run(); toasts.dismiss(t.id)"
        >
          {{ action.label }}
        </button>
      }
      <button
        class="grid size-11 place-items-center"
        aria-label="Cerrar aviso"
        (click)="toasts.dismiss(t.id)"
      >
        <mw-icon name="close" [size]="16" />
      </button>
    </div>
  }`,
})
export class ToastOutlet {
  protected readonly toasts = inject(Toasts);
}
