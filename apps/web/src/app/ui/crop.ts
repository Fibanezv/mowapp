import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { cropFamily, type CropFamily } from '@mowapp/shared';

export const CROP_LABELS: Record<CropFamily, string> = {
  trufa: 'Encina y trufa',
  cereal: 'Cereal',
  lavanda: 'Aromáticas',
  almendro: 'Frutales',
  vina: 'Viña',
  otro: 'Huerta y otros',
};

/** Ancho de la baldosa de cada textura, en unidades de plano. */
export const TILE: Record<CropFamily, number> = {
  trufa: 3,
  cereal: 1.2,
  lavanda: 2.2,
  almendro: 3.6,
  vina: 2.4,
  otro: 3,
};

/** Textura vista desde el aire: copas, surcos, espalderas o bancales. */
@Component({
  selector: 'pattern[mwCrop]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    patternUnits: 'userSpaceOnUse',
    '[attr.width]': 'tile()',
    '[attr.height]': 'tile()',
    '[attr.patternTransform]': '"rotate(" + angle() + ")"',
  },
  template: `
    @switch (family()) {
      @case ('trufa') {
        <svg:circle cx="1.6" cy="1.6" r=".85" fill="#000" fill-opacity=".2" />
        <svg:circle cx="1.4" cy="1.4" r=".8" fill="#fff" fill-opacity=".34" />
      }
      @case ('cereal') {
        <svg:rect width="1.2" height=".42" fill="#fff" fill-opacity=".38" />
      }
      @case ('lavanda') {
        <svg:rect width="2.2" height="1.15" fill="#fff" fill-opacity=".3" />
        <svg:circle cx="1.1" cy=".58" r=".36" fill="#000" fill-opacity=".2" />
      }
      @case ('almendro') {
        <svg:circle cx="1.9" cy="1.9" r="1.05" fill="#000" fill-opacity=".16" />
        <svg:circle cx="1.7" cy="1.7" r=".95" fill="#fff" fill-opacity=".42" />
      }
      @case ('vina') {
        <svg:rect y=".8" width="1.7" height=".7" fill="#fff" fill-opacity=".36" />
      }
      @default {
        <svg:rect x=".3" y=".3" width="2.4" height="1" fill="#fff" fill-opacity=".34" />
        <svg:rect x=".3" y="1.8" width="1.4" height=".9" fill="#000" fill-opacity=".18" />
      }
    }
  `,
})
export class CropPattern {
  readonly family = input.required<CropFamily>({ alias: 'mwCrop' });
  readonly angle = input(0);
  protected readonly tile = computed(() => TILE[this.family()]);
}

let next = 0;

/** Muestra de color y textura que acompaña al nombre del cultivo. */
@Component({
  selector: 'mw-crop-swatch',
  imports: [CropPattern],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block shrink-0 overflow-hidden rounded-[3px]', 'aria-hidden': 'true' },
  template: `<svg
    class="block h-full w-full"
    [attr.viewBox]="'0 0 ' + span() + ' ' + span()"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs><pattern [attr.id]="id" [mwCrop]="resolved()" [angle]="-18" /></defs>
    <rect width="100%" height="100%" [style.fill]="'var(--c-' + resolved() + ')'" />
    <rect width="100%" height="100%" [attr.fill]="'url(#' + id + ')'" />
  </svg>`,
})
export class CropSwatch {
  readonly crop = input<string | null>(null);
  readonly family = input<CropFamily>();
  /** Unidades de plano visibles: más alto, textura más fina. */
  readonly span = input(9);
  protected readonly id = `muestra-${next++}`;
  protected readonly resolved = computed(() => this.family() ?? cropFamily(this.crop()));
}
