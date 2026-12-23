import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  booleanAttribute,
  input,
  output,
  signal,
} from '@angular/core';
import { Farm } from '../core/farm';
import type { PlotShape } from '../core/series';
import type { Site } from '../core/sites';
import { PlotDrawing } from '../ui/plot-drawing';
import { State } from '../ui/state';

/** Plano de la finca. Con `links`, cada parcela lleva a su ficha; sin él, se queda elegida. */
@Component({
  selector: 'mw-farm-plan',
  imports: [PlotDrawing, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden rounded-[7px]' },
  styles: `
    :host {
      background: var(--land);
    }
    .plot {
      cursor: pointer;
      outline: none;
      transition: opacity 0.2s;
    }
    .rim {
      fill: transparent;
      stroke: transparent;
      stroke-linejoin: round;
      stroke-width: 2.5px;
      vector-effect: non-scaling-stroke;
    }
    .plot:hover .rim {
      stroke: var(--ink-2);
    }
    .plot.on .rim {
      stroke: var(--primary);
      stroke-width: 3.5px;
    }
    .plot:focus-visible .rim {
      stroke: var(--focus);
      stroke-width: 3.5px;
    }
    .dim {
      opacity: 0.5;
    }
    text {
      fill: var(--ink);
      stroke: var(--surface);
      paint-order: stroke;
      stroke-linejoin: round;
      pointer-events: none;
    }
  `,
  template: `
    @if (!scene().shapes.length) {
      <mw-state
        class="p-5"
        title="Todavía no hay parcelas dibujadas"
        text="Al dibujar una parcela en el mapa aparecerá aquí su plano."
      />
    }
    <svg
      class="absolute inset-0 h-full w-full"
      [attr.viewBox]="viewBox()"
      role="group"
      [attr.aria-label]="'Plano de parcelas' + (site() ? ', ' + site()!.name : '')"
    >
      @for (s of scene().shapes; track s.plot.id) {
        <g
          class="plot"
          [attr.role]="links() ? 'link' : 'button'"
          tabindex="0"
          [class.on]="chosen() === s.plot.id"
          [class.dim]="chosen() && chosen() !== s.plot.id"
          [attr.aria-pressed]="links() ? null : chosen() === s.plot.id"
          [attr.aria-label]="label(s)"
          (click)="pick.emit(s.plot.id)"
          (keydown.enter)="pick.emit(s.plot.id)"
          (keydown.space)="pick.emit(s.plot.id); $event.preventDefault()"
        >
          <g [mwPlot]="s" [scale]="detail()" />
          <polygon class="rim" [attr.points]="s.points" />
        </g>
      }
      @for (s of scene().shapes; track s.plot.id) {
        <text
          text-anchor="middle"
          aria-hidden="true"
          [attr.x]="s.cx"
          [attr.y]="s.cy"
          [attr.font-size]="px() * 13"
          [attr.stroke-width]="px() * 4"
          font-weight="640"
        >
          <tspan>{{ s.plot.name }}</tspan>
          @if (fits(s)) {
            <tspan [attr.x]="s.cx" [attr.dy]="px() * 16" [attr.font-size]="px() * 12" font-weight="480">
              {{ detailText(s) }}
            </tspan>
          }
        </text>
      }
    </svg>
  `,
})
export class FarmPlan {
  protected readonly farm = inject(Farm);
  readonly site = input<Site>();
  readonly links = input(false, { transform: booleanAttribute });
  /** Aire alrededor de las parcelas, sobre un plano de 100 de ancho. */
  readonly margin = input(2);
  readonly pick = output<string>();
  protected readonly chosen = computed(() => (this.links() ? null : this.farm.plotId()));
  protected readonly scene = computed(() => this.site()?.scene ?? { shapes: [], height: 60 });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly size = signal({ w: 800, h: 460 });
  protected readonly viewBox = computed(() => {
    const m = this.margin();
    return `${-m} ${-m} ${100 + 2 * m} ${this.scene().height + 2 * m}`;
  });
  /** Unidades de plano que ocupa un píxel: mantiene el texto al mismo tamaño siempre. */
  protected readonly px = computed(() => {
    const { w, h } = this.size();
    const m = 2 * this.margin();
    return Math.max((100 + m) / w, (this.scene().height + m) / h);
  });
  /** En pantallas pequeñas se dibujan menos plantas, más grandes. */
  protected readonly detail = computed(() => (this.px() > 0.2 ? 1.6 : 1));

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        const box = entry?.contentRect;
        if (box?.width) this.size.set({ w: box.width, h: box.height });
      });
      observer.observe(this.host.nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  /** El cultivo solo se escribe si cabe dentro de la parcela. */
  protected fits(s: PlotShape) {
    return s.width / this.px() > this.detailText(s).length * 6.4;
  }
  protected detailText(s: PlotShape) {
    return `${s.plot.crop ?? 'Sin cultivo'}, ${this.farm.area(s.plot.areaHa)}`;
  }
  protected label(s: PlotShape) {
    return `${s.plot.name}, ${this.detailText(s)}`;
  }
}
