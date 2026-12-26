import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import type { FarmDesign, GoodsDesign, LandDesign } from '@mowapp/shared';
import type { Good } from '../art/goods';
import { type DesignKind, DESIGNS } from '../core/designs';
import type { Site } from '../core/sites';
import { CropTexture } from './crop-texture';
import { FarmArt } from './farm-art';
import { Goods } from './goods';
import { PlotDrawing } from './plot-drawing';

/** Lo que se dibuja si no se elige nada. */
export interface AutoArt {
  crop?: string | null;
  good?: Good;
  site?: Site | null;
  /** De dónde sale: «Según el cultivo». */
  text: string;
}

let ids = 0;

/** Elige el dibujo de un elemento. Cerrado enseña el que tiene; los demás solo se dibujan al abrirlo. */
@Component({
  selector: 'mw-design-picker',
  imports: [CropTexture, FarmArt, Goods, NgTemplateOutlet, PlotDrawing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ng-template #art let-value>
      @switch (kind()) {
        @case ('land') {
          <mw-crop-texture
            class="absolute inset-0"
            [scale]="2.2"
            [crop]="auto().crop ?? null"
            [design]="land(value)"
          />
        }
        @case ('goods') {
          <mw-goods class="absolute! inset-0" [close]="true" [item]="good(value)" />
        }
        @default {
          @if (value) {
            <mw-farm-art class="absolute! inset-0" [design]="farm(value)" />
          } @else if (auto().site?.scene?.shapes?.length) {
            <svg
              class="absolute inset-0 h-full w-full bg-(--land) p-1.5"
              [attr.viewBox]="'-1 -1 102 ' + (auto().site!.scene.height + 2)"
            >
              @for (shape of auto().site!.scene.shapes; track shape.plot.id) {
                <g [mwPlot]="shape" [scale]="1.8" />
              }
            </svg>
          } @else {
            <span class="text-ink-2 absolute inset-0 grid place-items-center bg-(--land) text-xs">Plano</span>
          }
        }
      }
    </ng-template>

    <fieldset>
      <legend class="mb-1 text-sm font-semibold">Diseño</legend>
      <div class="border-line rounded-plot flex items-center gap-3 border p-2">
        <span
          class="relative h-14 shrink-0 overflow-hidden rounded-md"
          [class]="kind() === 'farm' ? 'w-22' : 'w-14'"
          aria-hidden="true"
          ><ng-container *ngTemplateOutlet="art; context: { $implicit: value() }"
        /></span>
        <span class="min-w-0 flex-1 leading-snug"
          ><span class="block font-medium">{{ current() }}</span
          ><span class="text-ink-2 block text-sm">{{ value() ? 'Elegido a mano' : auto().text }}</span></span
        >
        <button
          type="button"
          class="btn btn-quiet"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="id"
          (click)="open.set(!open())"
        >
          {{ open() ? 'Cerrar' : 'Cambiar' }}<span class="sr-only"> diseño</span>
        </button>
      </div>
      @if (open()) {
        <div class="border-line rounded-plot mt-2 max-h-80 overflow-y-auto border p-3" [id]="id">
          @for (g of groups(); track g.title) {
            <p class="text-ink-2 mt-4 mb-2 text-sm font-medium first:mt-0">{{ g.title }}</p>
            <div
              class="grid gap-x-2 gap-y-3"
              [class]="
                kind() === 'farm'
                  ? 'grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]'
                  : 'grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))]'
              "
            >
              @for (o of g.options; track o.value) {
                <label class="group relative block cursor-pointer text-center text-xs leading-tight">
                  <input
                    type="radio"
                    class="peer sr-only"
                    [name]="id"
                    [value]="o.value"
                    [checked]="o.value === value()"
                    (change)="value.set(o.value)"
                  />
                  <span
                    class="border-line group-hover:border-ink-2 peer-checked:border-primary peer-checked:ring-primary peer-focus-visible:outline-(--focus) relative mb-1 block h-16 overflow-hidden rounded-md border peer-checked:ring-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2"
                    ><ng-container *ngTemplateOutlet="art; context: { $implicit: o.value }"
                  /></span>
                  <span class="text-ink-2 peer-checked:text-ink peer-checked:font-semibold">{{
                    o.label
                  }}</span>
                </label>
              }
            </div>
          }
        </div>
      }
    </fieldset>
  `,
})
export class DesignPicker {
  readonly kind = input.required<DesignKind>();
  readonly auto = input.required<AutoArt>();
  readonly value = model('');
  protected readonly open = signal(false);
  protected readonly id = `diseno-${++ids}`;
  protected readonly groups = computed(() => [
    { title: 'Sin elegir', options: [{ value: '', label: 'Automático' }] },
    ...DESIGNS[this.kind()],
  ]);
  protected readonly current = computed(
    () =>
      this.groups()
        .flatMap((g) => g.options as { value: string; label: string }[])
        .find((o) => o.value === this.value())?.label ?? 'Automático',
  );
  protected readonly land = (value: string) => (value || null) as LandDesign | null;
  protected readonly farm = (value: string) => value as FarmDesign;
  private readonly basic: Good = { name: '', category: 'insumo', unit: '', crop: null };
  private readonly drawn = computed(() => {
    const good = this.auto().good ?? this.basic;
    return new Map(
      this.groups().flatMap((g) =>
        g.options.map((o) => [
          o.value as string,
          { ...good, design: (o.value || null) as GoodsDesign | null },
        ]),
      ),
    );
  });
  protected readonly good = (value: string): Good => this.drawn().get(value) ?? this.basic;
}
