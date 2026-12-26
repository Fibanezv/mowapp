import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface Amount {
  name: string;
  value: number;
  /** El valor escrito. */
  text: string;
  detail?: string;
}

/** Barras horizontales, de mayor a menor. Cada una lleva escrito su nombre y su valor. */
@Component({
  selector: 'mw-amounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `<ul class="flex flex-col gap-3">
    @for (r of rows(); track r.name) {
      <li>
        <p class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 font-medium">{{ r.name }}</span>
          <span class="whitespace-nowrap tabular-nums">
            @if (r.detail) {
              <span class="text-ink-2 mr-2 text-sm">{{ r.detail }}</span>
            }
            <span class="font-medium">{{ r.text }}</span></span
          >
        </p>
        @if (rows().length > 1) {
          <div class="bg-sunken mt-1 h-2.5 rounded-[3px]" aria-hidden="true">
            <div class="h-full rounded-[3px]" [style.background]="color()" [style.width.%]="r.share"></div>
          </div>
        }
      </li>
    }
  </ul>`,
})
export class Amounts {
  readonly items = input.required<Amount[]>();
  /** El del concepto que se mide. */
  readonly color = input('var(--mark)');
  protected readonly rows = computed(() => {
    const max = Math.max(1e-9, ...this.items().map((i) => i.value));
    return this.items().map((i) => ({ ...i, share: (i.value / max) * 100 }));
  });
}
