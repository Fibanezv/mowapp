import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import type { ApiError } from '@mowapp/shared';

/** Lo que se usa de un esquema de validación. */
interface Schema<T> {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

/** Texto para la persona a partir de un fallo de la API. */
export function apiMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
    const message = (error.error as Partial<ApiError> | null)?.message;
    if (message) return message;
  }
  return 'No se ha podido conectar con el servidor. Inténtalo de nuevo.';
}

/** Valida con el mismo esquema que la API y coloca cada error junto a su campo. */
export class Form<T> {
  readonly errors = signal<Record<string, string>>({});
  readonly problem = signal('');
  readonly busy = signal(false);

  constructor(private readonly schema: Schema<T>) {}

  /** También los de dentro de una lista: el error de `ring.3` sale en `ring`. */
  error(field: string) {
    const errors = this.errors();
    return errors[field] ?? Object.entries(errors).find(([key]) => key.startsWith(`${field}.`))?.[1] ?? '';
  }

  /** Devuelve `true` si se ha guardado. */
  async submit(event: Event, values: object, save: (data: T) => Promise<unknown>): Promise<boolean> {
    event.preventDefault();
    if (this.busy()) return false;
    const form = event.target as HTMLElement;
    this.problem.set('');
    this.errors.set({});
    const parsed = this.schema.safeParse(values);
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) errors[issue.path.join('.')] ??= issue.message;
      this.fail(form, errors);
      return false;
    }
    this.busy.set(true);
    try {
      await save(parsed.data);
      return true;
    } catch (error) {
      const fields = error instanceof HttpErrorResponse && (error.error as Partial<ApiError> | null)?.fields;
      if (fields && Object.keys(fields).length) this.fail(form, fields);
      else this.problem.set(apiMessage(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private fail(form: HTMLElement, errors: Record<string, string>) {
    this.errors.set(errors);
    setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }
}

let ids = 0;

export interface Option {
  value: string;
  label: string;
  group?: string;
}

/** Campo con etiqueta, ayuda y error. Con `options` es un desplegable. */
@Component({
  selector: 'mw-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <label class="mb-1 block text-sm font-semibold" [attr.for]="id">{{ label() }}</label>
    <div class="relative">
      @if (options()) {
        <select
          class="field"
          [id]="id"
          [attr.aria-invalid]="!!error()"
          [attr.aria-describedby]="describedBy()"
          (change)="read($event)"
        >
          @for (g of groups(); track $index) {
            @if (g.name) {
              <optgroup [label]="g.name">
                @for (o of g.options; track o.value) {
                  <option [value]="o.value" [selected]="o.value === value()">{{ o.label }}</option>
                }
              </optgroup>
            } @else {
              @for (o of g.options; track o.value) {
                <option [value]="o.value" [selected]="o.value === value()">{{ o.label }}</option>
              }
            }
          }
        </select>
      } @else if (type() === 'area') {
        <textarea
          class="field py-2.5"
          [rows]="rows()"
          [id]="id"
          [value]="value()"
          [attr.aria-invalid]="!!error()"
          [attr.aria-describedby]="describedBy()"
          (input)="read($event)"
        ></textarea>
      } @else {
        <input
          class="field"
          [class.pr-24]="type() === 'password'"
          [id]="id"
          [type]="shown() || type() === 'decimal' ? 'text' : type()"
          [attr.inputmode]="type() === 'decimal' ? 'decimal' : null"
          [attr.list]="suggestions().length ? id + '-list' : null"
          [value]="value()"
          [attr.autocomplete]="autocomplete()"
          [attr.autocapitalize]="type() === 'text' ? null : 'none'"
          [attr.spellcheck]="type() === 'text' ? null : 'false'"
          [attr.aria-invalid]="!!error()"
          [attr.aria-describedby]="describedBy()"
          (input)="read($event)"
        />
        @if (suggestions().length) {
          <datalist [id]="id + '-list'">
            @for (s of suggestions(); track s) {
              <option [value]="s"></option>
            }
          </datalist>
        }
        @if (type() === 'password') {
          <button
            type="button"
            class="text-ink-2 absolute inset-y-0 right-0 min-w-20 px-3 text-sm font-semibold"
            [attr.aria-pressed]="shown()"
            [attr.aria-label]="(shown() ? 'Ocultar ' : 'Mostrar ') + label().toLowerCase()"
            (click)="shown.set(!shown())"
          >
            {{ shown() ? 'Ocultar' : 'Mostrar' }}
          </button>
        }
      }
    </div>
    @if (error()) {
      <p class="text-danger mt-1 text-sm font-medium" [id]="id + '-error'">{{ error() }}</p>
    } @else if (hint()) {
      <p class="text-ink-2 mt-1 text-sm" [id]="id + '-hint'">{{ hint() }}</p>
    }
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly value = model('');
  readonly type = input<'text' | 'email' | 'password' | 'tel' | 'date' | 'decimal' | 'area'>('text');
  readonly rows = input(3);
  readonly suggestions = input<readonly string[]>([]);
  readonly autocomplete = input('off');
  readonly hint = input('');
  readonly error = input('');
  readonly options = input<Option[] | null>(null);
  /** Las opciones seguidas del mismo grupo van juntas. */
  protected readonly groups = computed(() => {
    const groups: { name: string; options: Option[] }[] = [];
    for (const o of this.options() ?? []) {
      if (groups.at(-1)?.name !== (o.group ?? '')) groups.push({ name: o.group ?? '', options: [] });
      groups.at(-1)!.options.push(o);
    }
    return groups;
  });
  protected readonly id = `campo-${++ids}`;
  protected readonly shown = signal(false);
  protected readonly describedBy = computed(() =>
    this.error() ? `${this.id}-error` : this.hint() ? `${this.id}-hint` : null,
  );

  protected read(event: Event) {
    this.value.set((event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value);
  }
}
