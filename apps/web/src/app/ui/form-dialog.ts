import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { filter } from 'rxjs/operators';
import type { DesignKind } from '../core/designs';
import { type AutoArt, DesignPicker } from './design-picker';
import { Field, Form, type Option } from './form';
import { Icon } from './icon';

export type Values = Record<string, string | boolean>;

export interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'date' | 'decimal' | 'area' | 'check' | 'design';
  options?: Option[];
  suggestions?: readonly string[];
  hint?: string;
  rows?: number;
  /** Con `type: 'design'`: de qué es el dibujo y cuál sale si no se elige ninguno. */
  design?: { kind: DesignKind; auto: AutoArt };
  /** Ocupa media fila en pantallas anchas. */
  half?: boolean;
}

export interface FormSpec<T> {
  title: string;
  /** Texto del botón principal. */
  action?: string;
  values: Values;
  /** Los campos pueden depender de lo que ya se ha elegido. */
  fields: (values: Values) => FieldDef[];
  /** Ajusta otros campos cuando cambia uno. */
  change?: (key: string, values: Values) => Values;
  schema: ConstructorParameters<typeof Form<T>>[0];
  input?: (values: Values) => object;
  save: (data: T) => Promise<unknown>;
  /** Devuelve `true` si se ha borrado y hay que cerrar. */
  remove?: () => Promise<boolean>;
}

/** Formulario en un diálogo, descrito por sus campos. */
@Component({
  selector: 'mw-form-dialog',
  imports: [DesignPicker, Field, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-surface rounded-plot block max-h-[90dvh] w-xl max-w-[calc(100vw-2rem)] overflow-auto',
  },
  template: `
    <form novalidate (submit)="submit($event)">
      <div class="p-6 pb-5">
        <h2 id="form-title" class="title mb-4 text-lg">{{ spec.title }}</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          @for (f of fields(); track f.key) {
            @if (f.type === 'check') {
              <label class="flex min-h-11 items-start gap-3 sm:col-span-2">
                <input
                  type="checkbox"
                  class="accent-primary mt-0.5 size-5 shrink-0"
                  [checked]="values()[f.key]"
                  (change)="set(f.key, checked($event))"
                />
                <span
                  ><span class="font-medium">{{ f.label }}</span
                  ><span class="text-ink-2 block text-sm">{{ f.hint }}</span></span
                >
              </label>
            } @else if (f.design; as d) {
              <mw-design-picker
                class="sm:col-span-2"
                [kind]="d.kind"
                [auto]="d.auto"
                [value]="text(f.key)"
                (valueChange)="set(f.key, $event)"
              />
            } @else {
              <mw-field
                [class]="f.half ? '' : 'sm:col-span-2'"
                [label]="f.label"
                [type]="plain(f)"
                [rows]="f.rows ?? 3"
                [options]="f.options ?? null"
                [suggestions]="f.suggestions ?? []"
                [hint]="f.hint ?? ''"
                [value]="text(f.key)"
                (valueChange)="set(f.key, $event)"
                [error]="form.error(f.key)"
              />
            }
          }
        </div>
        @if (problem()) {
          <p class="text-danger mt-4 font-medium" role="alert">{{ problem() }}</p>
        }
      </div>
      <div
        class="bg-surface border-line sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t px-6 py-4"
      >
        @if (spec.remove) {
          <button type="button" class="btn btn-danger mr-auto" (click)="remove()">
            <mw-icon name="trash" [size]="18" />Eliminar
          </button>
        }
        <button type="button" class="btn btn-quiet" (click)="ref.close(false)">Cancelar</button>
        <button class="btn btn-primary" [disabled]="form.busy()">{{ spec.action ?? 'Guardar' }}</button>
      </div>
    </form>
  `,
})
export class FormDialog {
  protected readonly spec = inject<FormSpec<unknown>>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly values = signal(this.spec.values);
  protected readonly fields = computed(() => this.spec.fields(this.values()));
  protected readonly form = new Form(this.spec.schema);
  /** También los errores de datos que no tienen un campo a la vista. */
  protected readonly problem = computed(() => {
    const keys = this.fields().map((f) => f.key);
    const loose = Object.entries(this.form.errors()).find(
      ([key]) => !keys.some((k) => key === k || key.startsWith(`${k}.`)),
    );
    return this.form.problem() || loose?.[1] || '';
  });

  constructor() {
    // Un clic fuera o Escape no deben tirar lo que ya se ha escrito.
    this.ref.disableClose = true;
    merge(this.ref.backdropClick, this.ref.keydownEvents.pipe(filter((e) => e.key === 'Escape')))
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.values() === this.spec.values) this.ref.close(false);
      });
  }

  protected plain({ type }: FieldDef) {
    return !type || type === 'check' || type === 'design' ? 'text' : type;
  }
  protected text(key: string) {
    return String(this.values()[key] ?? '');
  }
  protected checked(event: Event) {
    return (event.target as HTMLInputElement).checked;
  }
  protected set(key: string, value: string | boolean) {
    this.values.update((v) => {
      const next = { ...v, [key]: value };
      return this.spec.change?.(key, next) ?? next;
    });
  }
  protected async submit(event: Event) {
    const values = this.spec.input?.(this.values()) ?? this.values();
    if (await this.form.submit(event, values, this.spec.save)) this.ref.close(true);
  }
  protected async remove() {
    if (await this.spec.remove?.()) this.ref.close(true);
  }
}
