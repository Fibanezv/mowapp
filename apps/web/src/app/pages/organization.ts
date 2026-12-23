import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import {
  AREA_UNIT_LABELS,
  AREA_UNITS,
  type OrganizationInput,
  organizationInput,
  type OrganizationView,
} from '@mowapp/shared';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fieldNumber } from '../core/format';
import { Session } from '../core/session';
import { Field, Form } from '../ui/form';
import { Icon } from '../ui/icon';
import { State } from '../ui/state';
import { Toasts } from '../ui/toasts';

const EMPTY = { name: '', taxId: '', address: '', phone: '', areaUnit: 'ha', hourCost: '' };

@Component({
  selector: 'mw-organization',
  imports: [Field, Icon, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block max-w-2xl' },
  template: `
    <a
      routerLink="/mas"
      class="text-ink-2 -mt-1 mb-1 inline-flex min-h-11 items-center gap-1 font-medium md:hidden"
      ><mw-icon name="left" [size]="18" />Más</a
    >
    <h1 class="title mb-5 text-2xl">Empresa</h1>
    <section class="panel p-5" aria-label="Datos de la empresa">
      @if (data.status() === 'error') {
        <mw-state
          kind="error"
          title="No se han podido cargar los datos"
          action="Reintentar"
          (act)="data.reload()"
        />
      } @else if (!data.hasValue()) {
        <mw-state kind="loading" />
      } @else if (session.can('organization.edit')) {
        <form class="grid gap-4 sm:grid-cols-2" novalidate (submit)="submit($event)">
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
          <mw-field
            class="sm:col-span-2"
            label="Unidad de superficie"
            hint="Se usa para mostrar las parcelas a todo el equipo."
            [options]="units"
            [value]="values().areaUnit"
            (valueChange)="set('areaUnit', $event)"
            [error]="form.error('areaUnit')"
          />
          <mw-field
            class="sm:col-span-2"
            label="Coste de una hora de trabajo (€)"
            type="decimal"
            hint="Con los seguros sociales. Al ponerlo por primera vez se aplica también a las labores que no tienen precio; después, solo a las nuevas."
            [value]="values().hourCost"
            (valueChange)="set('hourCost', $event)"
            [error]="form.error('hourCost')"
          />
          @if (form.problem()) {
            <p class="text-danger font-medium sm:col-span-2" role="alert">{{ form.problem() }}</p>
          }
          <button class="btn btn-primary justify-self-start" [disabled]="form.busy()">Guardar</button>
        </form>
      } @else {
        <dl>
          @for (f of facts(); track f[0]) {
            <div class="border-line flex justify-between gap-4 border-b py-3 last:border-0">
              <dt class="text-ink-2">{{ f[0] }}</dt>
              <dd class="text-right font-medium">{{ f[1] }}</dd>
            </div>
          }
        </dl>
        <p class="text-ink-2 mt-4 text-sm">Solo un propietario puede cambiar estos datos.</p>
      }
    </section>
  `,
})
export class OrganizationPage {
  protected readonly session = inject(Session);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);
  protected readonly data = httpResource<OrganizationView>(() => '/api/v1/organization');
  protected readonly values = signal(EMPTY);
  protected readonly form = new Form(organizationInput);
  protected readonly units = AREA_UNITS.map((value) => ({ value, label: AREA_UNIT_LABELS[value] }));

  constructor() {
    effect(() => {
      if (this.data.hasValue()) this.values.set(toValues(this.data.value()));
    });
  }

  protected facts() {
    const o = this.values();
    const unit = AREA_UNIT_LABELS[o.areaUnit as OrganizationView['areaUnit']];
    return [
      ['Nombre', o.name],
      ['NIF', o.taxId || 'Sin anotar'],
      ['Teléfono', o.phone || 'Sin anotar'],
      ['Dirección', o.address || 'Sin anotar'],
      ['Unidad de superficie', unit],
      ...(this.session.can('costs.manage')
        ? [['Coste de una hora de trabajo', o.hourCost ? `${o.hourCost} €` : 'Sin anotar']]
        : []),
    ];
  }
  protected set(key: keyof typeof EMPTY, value: string) {
    this.values.update((v) => ({ ...v, [key]: value }));
  }
  protected submit(event: Event) {
    return this.form.submit(event, this.values(), async (data: OrganizationInput) => {
      const saved = await firstValueFrom(this.http.patch<OrganizationView>('/api/v1/organization', data));
      this.data.set(saved);
      this.session.setOrganization({ name: saved.name, areaUnit: saved.areaUnit });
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
