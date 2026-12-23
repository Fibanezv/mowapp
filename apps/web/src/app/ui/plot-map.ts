import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { type PlotView, type Position, ringArea, ringProblem } from '@mowapp/shared';
import type { Map as MapView } from 'maplibre-gl';
import { Farm } from '../core/farm';
import { Icon } from './icon';

const SPAIN: [Position, Position] = [
  [-9.4, 36],
  [3.4, 43.8],
];
/** Ortofoto del Plan Nacional de Ortofotografía Aérea, del IGN. */
const PHOTO =
  'https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible' +
  '&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}';

const points = (list: { x: number; y: number }[]) => list.map((p) => `${p.x},${p.y}`).join(' ');

/** Dibuja o corrige el contorno de una parcela sobre la foto aérea. */
@Component({
  selector: 'mw-plot-map',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  styles: `
    svg {
      pointer-events: none;
    }
    .shape {
      fill: rgb(255 255 255 / 0.16);
      stroke: #fff;
      stroke-width: 2.5;
      stroke-linejoin: round;
    }
    .other {
      fill: none;
      stroke: #fff;
      stroke-width: 1.25;
      stroke-dasharray: 5 4;
      opacity: 0.8;
    }
    text {
      fill: #fff;
      stroke: rgb(0 0 0 / 0.65);
      stroke-width: 3;
      paint-order: stroke;
      font-size: 12px;
      font-weight: 600;
      text-anchor: middle;
    }
    .handle {
      pointer-events: auto;
      cursor: grab;
      touch-action: none;
      outline: none;
    }
    .handle .dot {
      fill: #fff;
      stroke: #1f4531;
      stroke-width: 2.5;
    }
    .handle.half .dot {
      fill: rgb(255 255 255 / 0.65);
      stroke-width: 1.25;
    }
    .handle.on .dot {
      fill: #2c5a41;
      stroke: #fff;
    }
    .handle:focus-visible .dot {
      stroke: #1d63c4;
      stroke-width: 4;
    }
  `,
  template: `
    <div class="relative min-h-0 flex-1 overflow-hidden rounded-t-[7px] bg-[#3b4238]">
      <div #map class="!absolute inset-0"></div>
      <svg class="absolute inset-0 h-full w-full" role="group" aria-label="Contorno de la parcela">
        @for (o of around(); track o.id) {
          <polygon class="other" [attr.points]="o.points" />
          <text [attr.x]="o.x" [attr.y]="o.y">{{ o.name }}</text>
        }
        @if (closed()) {
          <polygon class="shape" [attr.points]="line()" />
        } @else {
          <polyline class="shape" style="fill: none" [attr.points]="line()" />
          @if (center(); as c) {
            <path
              [attr.d]="'M' + (c.x - 11) + ' ' + c.y + 'h22M' + c.x + ' ' + (c.y - 11) + 'v22'"
              stroke="#fff"
              stroke-width="2"
            />
          }
        }
        @for (h of halves(); track h.after) {
          <!-- Con teclado se añaden puntos desde el botón; esto es un atajo para el ratón y el dedo. -->
          <g class="handle half" aria-hidden="true" (pointerdown)="grabHalf($event, h.after)">
            <circle [attr.cx]="h.x" [attr.cy]="h.y" r="14" fill="transparent" />
            <circle class="dot" [attr.cx]="h.x" [attr.cy]="h.y" r="5" />
          </g>
        }
        @for (p of screen(); track $index; let i = $index) {
          <g
            class="handle"
            role="button"
            tabindex="0"
            [class.on]="selected() === i"
            [attr.aria-label]="'Punto ' + (i + 1) + ' de ' + ring().length"
            [attr.aria-pressed]="selected() === i"
            (pointerdown)="grab($event, i)"
            (focus)="selected.set(i)"
            (keydown)="key($event, i)"
          >
            <circle [attr.cx]="p.x" [attr.cy]="p.y" r="18" fill="transparent" />
            <circle class="dot" [attr.cx]="p.x" [attr.cy]="p.y" r="7.5" />
          </g>
        }
      </svg>
      <p
        class="bg-surface rounded-plot absolute top-3 left-3 max-w-[calc(100%-5rem)] px-3 py-2 text-sm font-medium"
        aria-live="polite"
      >
        {{ message() }}
      </p>
      @if (failed()) {
        <p
          class="bg-surface text-danger rounded-plot absolute bottom-9 left-3 max-w-[calc(100%-1.5rem)] px-3 py-2 text-sm font-medium"
          role="alert"
        >
          {{ failed() }}
        </p>
      }
    </div>
    <div class="border-line flex flex-wrap gap-2 border-t p-3" role="toolbar" aria-label="Contorno">
      <!-- Los botones no desaparecen: la barra cambiaría de alto y el mapa saltaría bajo el puntero. -->
      <button type="button" class="btn btn-quiet" [disabled]="!ready() || closed()" (click)="addAtCenter()">
        <mw-icon name="plus" [size]="18" />Punto en el centro
      </button>
      <button
        type="button"
        class="btn btn-quiet"
        [disabled]="closed() || ring().length < 3"
        (click)="close()"
      >
        Cerrar contorno
      </button>
      <button type="button" class="btn btn-quiet" [disabled]="!history().length" (click)="undo()">
        <mw-icon name="undo" [size]="18" />Deshacer
      </button>
      <button type="button" class="btn btn-quiet" [disabled]="selected() === null" (click)="removeSelected()">
        Borrar punto
      </button>
      <button type="button" class="btn btn-quiet" [disabled]="!ring().length" (click)="clear()">
        Borrar todo
      </button>
    </div>
  `,
})
export class PlotMap {
  /** Vértices, sin repetir el primero. */
  readonly ring = model.required<Position[]>();
  /** Las demás parcelas, como referencia. */
  readonly others = input<PlotView[]>([]);
  private readonly farm = inject(Farm);
  private readonly holder = viewChild.required<ElementRef<HTMLElement>>('map');
  private map: MapView | null = null;
  protected readonly ready = signal(false);
  protected readonly failed = signal('');
  protected readonly closed = signal(false);
  protected readonly selected = signal<number | null>(null);
  protected readonly history = signal<{ ring: Position[]; closed: boolean }[]>([]);
  /** Cambia con cada movimiento del mapa, para volver a colocar el dibujo. */
  private readonly moves = signal(0);

  protected readonly screen = computed(() => this.project(this.ring()));
  protected readonly line = computed(() => points(this.screen()));
  protected readonly center = computed(() => {
    this.moves();
    const box = this.ready() ? this.map?.getContainer() : null;
    return box ? { x: box.clientWidth / 2, y: box.clientHeight / 2 } : null;
  });
  protected readonly halves = computed(() => {
    const list = this.screen();
    if (!this.closed()) return [];
    return list.flatMap((a, after) => {
      const b = list[(after + 1) % list.length]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 44) return [];
      return [{ after, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
    });
  });
  protected readonly around = computed(() =>
    this.others()
      .filter((p) => p.ring.length > 3 && p.center)
      .map((p) => {
        const [at] = this.project([p.center!]);
        const ring = this.project(p.ring);
        const xs = ring.map((q) => q.x);
        // De lejos los nombres no caben y se pisarían.
        const fits = Math.max(...xs) - Math.min(...xs) > p.name.length * 8;
        return { id: p.id, name: fits ? p.name : '', points: points(ring), x: at?.x ?? 0, y: at?.y ?? 0 };
      }),
  );
  protected readonly message = computed(() => {
    const ring = this.ring();
    if (!ring.length) return 'Marca en el mapa las esquinas de la parcela';
    if (ring.length < 3)
      return `${ring.length === 1 ? '1 punto' : '2 puntos'}: faltan al menos ${3 - ring.length}`;
    return ringProblem(ring) ?? this.farm.area(ringArea(ring), 2);
  });

  constructor() {
    const destroy = inject(DestroyRef);
    let gone = false;
    destroy.onDestroy(() => {
      gone = true;
      this.map?.remove();
    });
    afterNextRender(async () => {
      this.closed.set(this.ring().length > 2);
      try {
        const [lib] = await Promise.all([import('maplibre-gl'), loadStyles()]);
        if (!gone) this.start(lib);
      } catch {
        this.failed.set('No se ha podido abrir el mapa. Puedes guardar la parcela y dibujarla más tarde.');
      }
    });
  }

  private start(lib: typeof import('maplibre-gl')) {
    lib.setWorkerUrl(new URL('mapa/worker.js', document.baseURI).href);
    const own = this.ring();
    const near = own.length ? own : this.others().flatMap((p) => p.ring);
    const lons = near.map((p) => p[0]);
    const lats = near.map((p) => p[1]);
    const map = new lib.Map({
      container: this.holder().nativeElement,
      style: {
        version: 8,
        sources: {
          foto: {
            type: 'raster',
            tiles: [PHOTO],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Foto aérea: PNOA, © Instituto Geográfico Nacional',
          },
        },
        layers: [{ id: 'foto', type: 'raster', source: 'foto' }],
      },
      bounds: near.length
        ? [
            [Math.min(...lons), Math.min(...lats)],
            [Math.max(...lons), Math.max(...lats)],
          ]
        : SPAIN,
      fitBoundsOptions: { padding: near.length ? 70 : 0, maxZoom: 18 },
      maxZoom: 21,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: false },
      locale: {
        'Map.Title': 'Mapa',
        'NavigationControl.ZoomIn': 'Acercar',
        'NavigationControl.ZoomOut': 'Alejar',
        'GeolocateControl.FindMyLocation': 'Ir a donde estoy',
        'GeolocateControl.LocationNotAvailable': 'Ubicación no disponible',
      },
    });
    map.touchZoomRotate.disableRotation();
    map.doubleClickZoom.disable();
    map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new lib.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    map.on('move', () => this.moves.update((n) => n + 1));
    map.on('resize', () => this.moves.update((n) => n + 1));
    map.on('error', () => this.failed.set('No se carga la foto aérea. Comprueba la conexión.'));
    map.on('data', (e) => {
      if (e.dataType === 'source' && 'tile' in e) this.failed.set('');
    });
    map.on('click', (e) => {
      if (this.closed()) this.selected.set(null);
      else this.add([e.lngLat.lng, e.lngLat.lat]);
    });
    this.map = map;
    this.ready.set(true);
  }

  private project(ring: Position[]) {
    this.moves();
    const map = this.ready() ? this.map : null;
    return map ? ring.map((p) => map.project(p)).map(({ x, y }) => ({ x, y })) : [];
  }

  private remember() {
    this.history.update((h) => [...h.slice(-99), { ring: this.ring(), closed: this.closed() }]);
  }
  protected undo() {
    const last = this.history().at(-1);
    if (!last) return;
    this.history.update((h) => h.slice(0, -1));
    this.ring.set(last.ring);
    this.closed.set(last.closed);
    this.selected.set(null);
  }
  protected clear() {
    this.remember();
    this.ring.set([]);
    this.closed.set(false);
    this.selected.set(null);
  }
  protected close() {
    this.remember();
    this.closed.set(true);
    this.selected.set(null);
  }
  private add(point: Position) {
    this.remember();
    this.ring.update((r) => [...r, round(point)]);
  }
  protected addAtCenter() {
    const c = this.map?.getCenter();
    if (c) this.add([c.lng, c.lat]);
  }
  protected removeSelected() {
    const i = this.selected();
    if (i === null) return;
    this.remember();
    this.ring.update((r) => r.filter((_, j) => j !== i));
    if (this.ring().length < 3) this.closed.set(false);
    this.selected.set(null);
  }

  protected grabHalf(event: PointerEvent, after: number) {
    const half = this.halves().find((h) => h.after === after)!;
    const at = this.map!.unproject([half.x, half.y]);
    this.remember();
    this.ring.update((r) => r.toSpliced(after + 1, 0, round([at.lng, at.lat])));
    this.drag(event, after + 1, false);
  }
  protected grab(event: PointerEvent, i: number) {
    // Tocar el primer punto cierra el contorno, como en cualquier programa de dibujo.
    if (!this.closed() && i === 0 && this.ring().length > 2) {
      event.preventDefault();
      return this.close();
    }
    this.drag(event, i, true);
  }
  private drag(event: PointerEvent, i: number, remember: boolean) {
    if (event.button) return;
    event.stopPropagation();
    event.preventDefault();
    this.selected.set(i);
    const box = this.holder().nativeElement.getBoundingClientRect();
    // El punto no salta al cursor si se coge por el borde.
    const start = this.map!.project(this.ring()[i]!);
    const dx = start.x - (event.clientX - box.left);
    const dy = start.y - (event.clientY - box.top);
    let moved = false;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 3) return;
      if (!moved && remember) this.remember();
      moved = true;
      const at = this.map!.unproject([e.clientX - box.left + dx, e.clientY - box.top + dy]);
      this.place(i, [at.lng, at.lat]);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }
  private place(i: number, point: Position) {
    this.ring.update((r) => r.with(i, round(point)));
  }

  protected key(event: KeyboardEvent, i: number) {
    const step = event.shiftKey ? 10 : 1;
    const [dx, dy] = (
      { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<
        string,
        [number, number]
      >
    )[event.key] ?? [0, 0];
    if (dx || dy) {
      const at = this.map!.project(this.ring()[i]!);
      const to = this.map!.unproject([at.x + dx, at.y + dy]);
      this.remember();
      this.place(i, [to.lng, to.lat]);
    } else if (event.key === 'Delete' || event.key === 'Backspace') this.removeSelected();
    else return;
    event.preventDefault();
  }
}

/** Seis decimales: unos diez centímetros. */
const round = ([lon, lat]: Position): Position => [+lon.toFixed(6), +lat.toFixed(6)];

let styles: Promise<void> | undefined;
/** Los estilos del mapa solo se cargan al abrirlo. */
const loadStyles = () =>
  (styles ??= new Promise((done) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'mapa/map.css';
    link.onload = link.onerror = () => done();
    document.head.append(link);
  }));
