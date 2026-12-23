import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { CROP_FAMILIES } from '@mowapp/shared';
import { Farm } from '../core/farm';
import { dayDiff, dueLabel, longDate, num } from '../core/format';
import { aerial, type PlotShape } from '../core/series';
import { CROP_LABELS, CropPattern, CropSwatch } from '../ui/crop';
import { Icon } from '../ui/icon';
import { Tip } from '../ui/tip';

let next = 0;

/** La finca desde el aire. Elegir una parcela filtra el resto de widgets. */
@Component({
  selector: 'mw-aerial',
  imports: [CropPattern, CropSwatch, Icon, Tip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block h-full min-h-72 overflow-hidden' },
  styles: `
    :host {
      background: var(--land);
    }
    .plot {
      cursor: pointer;
      outline: none;
      transition: opacity 0.25s;
    }
    .plot .edge {
      fill: none;
      stroke: transparent;
      stroke-width: 0.7;
      transition: stroke 0.15s;
    }
    .plot:hover .edge {
      stroke: #fff;
    }
    .plot.on .edge {
      stroke: #f2c91b;
      stroke-width: 1.1;
    }
    .plot:focus-visible .edge {
      stroke: var(--focus);
      stroke-width: 1.2;
    }
    .dim {
      opacity: 0.38;
    }
    .name {
      fill: #fff;
      font-stretch: 112%;
      font-weight: 720;
      letter-spacing: -0.01em;
      paint-order: stroke;
      stroke: rgb(8 18 14 / 0.72);
      stroke-linejoin: round;
      pointer-events: none;
    }
    .cloud {
      fill: #06140f;
      animation: drift linear infinite;
      pointer-events: none;
    }
    @keyframes drift {
      from {
        transform: translateX(-75px);
      }
      to {
        transform: translateX(190px);
      }
    }
    .panel {
      animation: up 0.24s cubic-bezier(0.2, 0.9, 0.3, 1);
    }
    @keyframes up {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
  `,
  template: `
    <svg
      class="absolute inset-0 h-full w-full"
      [attr.viewBox]="viewBox()"
      [attr.preserveAspectRatio]="layout() === 'side' ? 'xMaxYMid' : 'xMidYMin'"
      role="group"
      aria-label="Plano de parcelas"
    >
      <defs>
        @for (s of scene().shapes; track s.plot.id) {
          <svg:pattern [attr.id]="id(s)" [mwCrop]="s.family" [angle]="s.angle" />
        }
      </defs>
      <g fill="none" stroke="var(--contour)" stroke-width=".35" aria-hidden="true">
        @for (c of contours; track c) {
          <path [attr.d]="c" />
        }
      </g>
      @for (s of scene().shapes; track s.plot.id) {
        <g
          class="plot"
          role="button"
          tabindex="0"
          [class.on]="farm.plotId() === s.plot.id"
          [class.dim]="farm.plotId() && farm.plotId() !== s.plot.id"
          [attr.aria-pressed]="farm.plotId() === s.plot.id"
          [attr.aria-label]="tip(s)"
          [mwTip]="tip(s)"
          (click)="farm.toggle(s.plot.id)"
          (keydown.enter)="farm.toggle(s.plot.id)"
          (keydown.space)="farm.toggle(s.plot.id); $event.preventDefault()"
        >
          <polygon [attr.points]="s.points" [style.fill]="'var(--c-' + s.family + ')'" />
          <polygon [attr.points]="s.points" [attr.fill]="'url(#' + id(s) + ')'" />
          <polygon class="edge" [attr.points]="s.points" stroke-linejoin="round" />
        </g>
      }
      @if (clouds(); as c) {
        <g aria-hidden="true">
          @for (y of c.rows; track y; let i = $index) {
            <path
              class="cloud"
              [attr.d]="
                'M0 ' +
                y +
                'c2-7 12-8 16-3 5-6 17-4 17 3 8-1 12 8 4 11-5 3-12 0-15 1-6 3-14 2-16-1-9 2-14-8-6-11z'
              "
              [style.opacity]="c.opacity"
              [style.animation-duration.s]="c.seconds * (1 + i * 0.25)"
              [style.animation-delay.s]="-c.seconds * (0.35 + i * 0.3)"
            />
          }
        </g>
      }
      @for (s of scene().shapes; track s.plot.id) {
        @if (s.plot.name.length * font() * 0.62 < s.width * 0.92 || farm.plotId() === s.plot.id) {
          <text
            class="name"
            text-anchor="middle"
            aria-hidden="true"
            [attr.x]="s.cx"
            [attr.y]="s.cy"
            [attr.font-size]="font()"
            [attr.stroke-width]="font() * 0.22"
          >
            {{ s.plot.name }}
          </text>
        }
      }
    </svg>
    @if (farm.plot(); as p) {
      <div
        class="panel bg-surface text-ink rounded-plot absolute p-3"
        [class]="place()"
        [style.width.px]="layout() === 'side' ? cardWidth() : null"
        aria-live="polite"
      >
        <div class="flex items-start gap-2">
          <mw-crop-swatch class="mt-0.5 size-7" [crop]="p.crop" />
          <b class="wide min-w-0 flex-1 text-lg leading-tight">{{ p.name }}</b>
          <button
            class="-m-2 grid size-11 shrink-0 place-items-center"
            aria-label="Quitar la selección"
            (click)="farm.plotId.set(null)"
          >
            <mw-icon name="close" [size]="18" />
          </button>
        </div>
        <p class="figure mt-2 text-3xl">{{ num(p.areaHa ?? 0) }} <span class="text-base">ha</span></p>
        <p class="mt-1 text-sm">{{ p.crop ?? 'Sin cultivo' }}{{ p.variety ? ', ' + p.variety : '' }}</p>
        <p class="text-ink-2 text-sm">{{ lastWork() }}</p>
      </div>
    } @else if (layout() !== 'over') {
      <ul
        class="absolute grid gap-x-4 gap-y-1.5"
        [class]="place()"
        [style.width.px]="layout() === 'side' ? cardWidth() : null"
        aria-label="Superficie por cultivo"
      >
        @for (c of crops(); track c.family) {
          <li class="flex items-center gap-2 text-sm">
            <mw-crop-swatch class="size-6" [family]="c.family" />
            <span class="leading-tight"
              ><b class="block tabular-nums">{{ num(c.ha) }} ha</b>{{ labels[c.family] }}</span
            >
          </li>
        }
      </ul>
    }
  `,
})
export class AerialWidget {
  protected readonly farm = inject(Farm);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly uid = next++;
  private readonly size = signal({ w: 800, h: 520 });
  protected readonly num = num;
  protected readonly scene = computed(() => aerial(this.farm.plots()));
  protected readonly contours = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) =>
      `M-60 ${i * 15 - 18}C-20 ${i * 14 - 32} 20 ${i * 16 + 4} 60 ${i * 14 - 14}S130 ${i * 17 - 30} 170 ${i * 15 - 10}`,
  );
  protected readonly viewBox = computed(() => `-3 -4 106 ${this.scene().height + 8}`);
  /** Letra de unos 14 píxeles sea cual sea el tamaño del widget. */
  protected readonly font = computed(() => {
    const { w, h } = this.size();
    return 14 / Math.max(0.1, Math.min(w / 106, h / (this.scene().height + 8)));
  });
  private readonly ratio = computed(() => 106 / (this.scene().height + 8));
  private readonly spare = computed(() => this.size().w - this.size().h * this.ratio());
  /** La ficha ocupa el terreno libre: al lado, debajo o, si no queda sitio, encima. */
  protected readonly layout = computed<'side' | 'below' | 'over'>(() => {
    const { w, h } = this.size();
    if (this.spare() > 125) return 'side';
    return h - w / this.ratio() > 160 ? 'below' : 'over';
  });
  protected readonly cardWidth = computed(() => Math.min(240, this.spare() + 24));
  protected readonly place = computed(() =>
    this.layout() === 'side'
      ? 'left-3 bottom-3'
      : `inset-x-3 bottom-3${this.farm.plot() ? '' : ' grid-cols-2'}`,
  );
  protected readonly labels = CROP_LABELS;
  protected readonly crops = computed(() =>
    CROP_FAMILIES.map((family) => ({
      family,
      ha: this.scene()
        .shapes.filter((s) => s.family === family)
        .reduce((sum, s) => sum + (s.plot.areaHa ?? 0), 0),
    })).filter((c) => c.ha > 0),
  );
  protected readonly clouds = computed(() => {
    const w = this.farm.weather();
    if (!w || w.cloudCover < 10) return null;
    const rows = [14, 48, 31].slice(0, Math.ceil(w.cloudCover / 34));
    return { rows, opacity: 0.1 + w.cloudCover / 900, seconds: Math.max(35, 150 - w.windKmh * 4) };
  });
  protected readonly lastWork = computed(() => {
    const last = this.farm.activities()[0];
    return last ? `Última labor: ${longDate(last.date)}` : 'Sin labores este año';
  });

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

  protected id(s: PlotShape) {
    return `surco-${this.uid}-${s.plot.id}`;
  }
  protected tip(s: PlotShape) {
    const open = (this.farm.data()?.tasks ?? []).filter((t) => t.plotId === s.plot.id && t.status !== 'done');
    const first = open.sort((a, b) => dayDiff(a.dueAt ?? '2999-01-01') - dayDiff(b.dueAt ?? '2999-01-01'))[0];
    const task = first ? `\n${first.title}: ${dueLabel(first.dueAt).toLowerCase()}` : '';
    return `${s.plot.name}, ${s.plot.crop ?? 'sin cultivo'}, ${num(s.plot.areaHa ?? 0)} ha${task}`;
  }
}
