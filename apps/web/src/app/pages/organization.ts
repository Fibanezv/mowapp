import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  AREA_UNIT_LABELS,
  AREA_UNITS,
  type OrganizationInput,
  organizationInput,
  type OrganizationView,
} from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { Farm } from '../core/farm';
import { fieldNumber, num } from '../core/format';
import { Session } from '../core/session';
import { Field, Form } from '../ui/form';
import { Icon, type IconName } from '../ui/icon';
import { Initials } from '../ui/initials';
import { State } from '../ui/state';
import { COMPANY_TABS, Tabs } from '../ui/tabs';
import { Toasts } from '../ui/toasts';
import { PageTitle } from '../shell/page-title';

const EMPTY = { name: '', taxId: '', address: '', phone: '', areaUnit: 'ha', hourCost: '' };

interface Fact {
  icon: IconName;
  label: string;
  text: string | null;
  href?: string | null;
  hint?: string;
}

/** Los datos de la empresa para consultarlos; quien puede los cambia en la misma ficha. */
@Component({
  selector: 'mw-organization',
  imports: [Field, Icon, Initials, PageTitle, State, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 mwTitle>Empresa</h1>
      @if (data.hasValue() && canEdit && !editing()) {
        <button class="btn btn-edit" (click)="edit()"><mw-icon name="edit" [size]="18" />Editar datos</button>
      }
    </header>
    @if (session.can('sales.view')) {
      <mw-tabs label="Empresa" [tabs]="tabs" />
    }
    @if (data.status() === 'error') {
      <mw-state
        class="panel p-5"
        kind="error"
        title="No se han podido cargar los datos"
        action="Reintentar"
        (act)="data.reload()"
      />
    } @else if (!data.hasValue()) {
      <mw-state class="panel p-5" kind="loading" />
    } @else {
      <section class="panel overflow-hidden" aria-label="Datos de la empresa">
        <header class="border-line flex items-center gap-4 border-b bg-(--land) p-5">
          <mw-initials
            class="bg-surface! text-ink! border-line rounded-plot size-14 border text-xl"
            [name]="data.value().name"
          />
          <div class="min-w-0">
            <h2 class="title text-xl break-words">{{ data.value().name }}</h2>
            <p class="text-ink-2">{{ size() }}</p>
          </div>
        </header>
        @if (editing()) {
          <form novalidate (submit)="submit($event)">
            <div class="grid lg:grid-cols-2">
              <fieldset class="grid content-start gap-4 p-5 sm:grid-cols-2">
                <legend class="title float-left mb-1 sm:col-span-2">Identificación y contacto</legend>
                <mw-field
                  class="sm:col-span-2"
                  label="Nombre"
                  autocomplete="organization"
                  [value]="values().name"
                  (valueChange)="set('name', $event)"
                  [error]="form.error('name')"
                />
                <mw-field
                  label="NIF"
                  [value]="values().taxId"
                  (valueChange)="set('taxId', $event)"
                  [error]="form.error('taxId')"
                />
                <mw-field
                  label="Teléfono"
                  type="tel"
                  autocomplete="tel"
                  [value]="values().phone"
                  (valueChange)="set('phone', $event)"
                  [error]="form.error('phone')"
                />
                <mw-field
                  class="sm:col-span-2"
                  label="Dirección"
                  autocomplete="street-address"
                  [value]="values().address"
                  (valueChange)="set('address', $event)"
                  [error]="form.error('address')"
                />
              </fieldset>
              <fieldset class="border-line grid content-start gap-4 p-5 max-lg:border-t lg:border-l">
                <legend class="title float-left mb-1">Medidas y costes</legend>
                <mw-field
                  label="Unidad de superficie"
                  [hint]="hints.area"
                  [options]="units"
                  [value]="values().areaUnit"
                  (valueChange)="set('areaUnit', $event)"
                  [error]="form.error('areaUnit')"
                />
                <mw-field
                  label="Coste de una hora de trabajo (€)"
                  type="decimal"
                  [hint]="hints.hour"
                  [value]="values().hourCost"
                  (valueChange)="set('hourCost', $event)"
                  [error]="form.error('hourCost')"
                />
              </fieldset>
            </div>
            @if (form.problem()) {
              <p class="text-danger px-5 pb-4 font-medium" role="alert">{{ form.problem() }}</p>
            }
            <footer class="border-line bg-sunken flex flex-wrap justify-end gap-2 border-t px-5 py-3">
              <button type="button" class="btn btn-quiet" (click)="cancel()">Cancelar</button>
              <button class="btn btn-primary" [disabled]="form.busy()">Guardar</button>
            </footer>
          </form>
        } @else {
          <div class="grid lg:grid-cols-2">
            @for (g of facts(); track g.title) {
              <div class="border-line p-5 not-first:max-lg:border-t not-first:lg:border-l">
                <h3 class="title mb-2">{{ g.title }}</h3>
                <dl>
                  @for (f of g.facts; track f.label) {
                    <div class="border-line flex gap-3 border-t py-3">
                      <mw-icon class="text-ink-2 mt-0.5" [name]="f.icon" [size]="20" />
                      <div class="min-w-0 flex-1">
                        <dt class="text-ink-2 text-sm">{{ f.label }}</dt>
                        <dd class="font-medium break-words" [class.text-ink-2]="!f.text">
                          @if (f.href) {
                            <a class="underline underline-offset-4" [href]="f.href">{{ f.text }}</a>
                          } @else {
                            {{ f.text || 'Sin anotar' }}
                          }
                        </dd>
                        @if (f.hint) {
                          <p class="text-ink-2 mt-0.5 text-sm">{{ f.hint }}</p>
                        }
                      </div>
                    </div>
                  }
                </dl>
              </div>
            }
          </div>
          @if (!canEdit) {
            <p class="border-line bg-sunken text-ink-2 border-t px-5 py-3 text-sm">
              Solo un propietario puede cambiar estos datos.
            </p>
          }
        }
      </section>
    }
  `,
})
export class OrganizationPage {
  protected readonly session = inject(Session);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  protected readonly data = httpResource<OrganizationView>(() => '/api/v1/organization');
  private readonly farm = inject(Farm);
  protected readonly tabs = COMPANY_TABS;
  protected readonly canEdit = this.session.can('organization.edit');
  protected readonly editing = signal(false);
  protected readonly hints = {
    area: 'Se usa para mostrar las parcelas a todo el equipo.',
    hour: 'Con los seguros sociales. Al ponerlo por primera vez se aplica también a las labores que no tienen precio; después, solo a las nuevas.',
  };
  protected readonly values = signal(EMPTY);
  protected readonly form = new Form(organizationInput);
  protected readonly units = AREA_UNITS.map((value) => ({ value, label: AREA_UNIT_LABELS[value] }));

  /** Cuánto lleva la empresa, para situar los datos. */
  protected readonly size = computed(() => {
    const plots = this.farm.plots();
    if (!plots.length) return 'Todavía sin parcelas';
    const farms = this.farm.sites().filter((s) => s.id).length;
    return [
      plots.length === 1 ? '1 parcela' : `${num(plots.length)} parcelas`,
      farms > 1 ? `en ${num(farms)} fincas` : '',
    ]
      .filter(Boolean)
      .join(' ');
  });
  protected readonly facts = computed((): { title: string; facts: Fact[] }[] => {
    const o = this.data.value()!;
    return [
      {
        title: 'Identificación y contacto',
        facts: [
          { icon: 'company', label: 'Nombre', text: o.name },
          { icon: 'orders', label: 'NIF', text: o.taxId },
          {
            icon: 'person',
            label: 'Teléfono',
            text: o.phone,
            href: o.phone && `tel:${o.phone.replace(/\s/g, '')}`,
          },
          { icon: 'farm', label: 'Dirección', text: o.address },
        ],
      },
      {
        title: 'Medidas y costes',
        facts: [
          {
            icon: 'plot',
            label: 'Unidad de superficie',
            text: AREA_UNIT_LABELS[o.areaUnit],
            hint: this.hints.area,
          },
          ...(this.session.can('costs.manage')
            ? [
                {
                  icon: 'payments',
                  label: 'Coste de una hora de trabajo',
                  text: o.hourCost ? `${fieldNumber(o.hourCost)} €` : null,
                  hint: 'Con él se calcula la mano de obra de cada labor.',
                } satisfies Fact,
              ]
            : []),
        ],
      },
    ];
  });
  protected edit() {
    this.values.set(toValues(this.data.value()!));
    this.editing.set(true);
  }
  protected cancel() {
    this.form.errors.set({});
    this.form.problem.set('');
    this.editing.set(false);
  }
  protected set(key: keyof typeof EMPTY, value: string) {
    this.values.update((v) => ({ ...v, [key]: value }));
  }
  protected submit(event: Event) {
    return this.form.submit(event, this.values(), async (data: OrganizationInput) => {
      const saved = await firstValueFrom(this.http.patch<OrganizationView>('/api/v1/organization', data));
      this.data.set(saved);
      this.session.setOrganization({ name: saved.name, areaUnit: saved.areaUnit });
      this.editing.set(false);
      this.toasts.show('Datos guardados');
    });
  }
}

const toValues = (o: OrganizationView) => ({
  name: o.name,
  taxId: o.taxId ?? '',
  address: o.address ?? '',
  phone: o.phone ?? '',
  areaUnit: o.areaUnit as string,
  hourCost: fieldNumber(o.hourCost),
});
