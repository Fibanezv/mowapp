import { Dialog } from '@angular/cdk/dialog';
import { inject, Injectable } from '@angular/core';
import {
  ACTIVITY_FIELDS,
  ACTIVITY_KINDS,
  ACTIVITY_LABELS,
  type ActivityInput,
  activityInput,
  type ActivityKind,
  type ActivityView,
  type CampaignInput,
  campaignInput,
  type CampaignView,
  type CropInput,
  cropInput,
  type CropView,
  type FarmInput,
  farmInput,
  type FarmView,
  ITEM_CATEGORIES,
  ITEM_CATEGORY_LABELS,
  type ItemCategory,
  type ItemInput,
  itemInput,
  type ItemView,
  type LotInput,
  lotInput,
  type LotView,
  MOVEMENT_KINDS,
  MOVEMENT_LABELS,
  type MovementInput,
  movementInput,
  type MovementKind,
  hoursArePaid,
  optionalNumber,
  type OrganizationView,
  type PersonView,
  PLANTING_LABELS,
  PLANTING_STATUSES,
  type PlantingInput,
  plantingInput,
  type PlantingView,
  PRIORITIES,
  PRIORITY_LABELS,
  REPEAT_LABELS,
  REPEATS,
  sameUnit,
  type TaskInput,
  taskInput,
  type TaskView,
} from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import type { DesignKind } from '../core/designs';
import { Farm } from '../core/farm';
import { expiry, fieldNumber, price, quantity, todayIso } from '../core/format';
import { Records } from '../core/records';
import { Session } from '../core/session';
import { apiMessage, type Option } from '../ui/form';
import type { AutoArt } from '../ui/design-picker';
import { type FieldDef, FormDialog, type FormSpec, type Values } from '../ui/form-dialog';
import { FormRows } from '../ui/form-rows';
import { Toasts } from '../ui/toasts';
import { TaskSheet } from './task-sheet';

export const options = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  keys.map((value) => ({ value: value as string, label: labels[value] }));
export const named = (rows: { id: string; name: string }[]) =>
  rows.map((r) => ({ value: r.id, label: r.name }));
export const none = (label: string) => ({ value: '', label });

/** Campo para elegir el dibujo. */
const design = (kind: DesignKind, auto: AutoArt): FieldDef => ({
  key: 'design',
  label: 'Diseño',
  type: 'design',
  design: { kind, auto },
});

const UNITS = ['kg', 't', 'l', 'cajas', 'sacos', 'unidades'];
const QUALITIES = ['Extra', 'Primera', 'Segunda', 'Destrío'];
const DESTINATIONS = ['Almacén', 'Cooperativa', 'Venta directa', 'Consumo propio'];

const REASONS: Record<MovementKind, string[]> = {
  entrada: ['Compra', 'Existencias iniciales', 'Devolución'],
  salida: ['Consumo', 'Venta', 'Merma', 'Caducado'],
  ajuste: ['Recuento', 'Rotura', 'Pérdida'],
};

export const add = (a: number, b: number) => +(a + b).toFixed(3);
const wholeHarvest = optionalNumber(100_000_000);
/** Lo que falta por guardar de una cosecha, según la cantidad escrita. */
const remaining = (written: unknown, stored: number) => {
  const total = wholeHarvest.safeParse(written).data ?? null;
  return total === null ? null : Math.max(0, add(total, -stored));
};

type Lots = ItemView['lots'];
/** Lo que se puede usar: lo reservado por los pedidos confirmados no cuenta. */
export const free = (x: { quantity: number; reserved: number }) => add(x.quantity, -x.reserved);
/** Artículo con sus existencias libres, también en cada lote. */
export const onlyFree = (i: ItemView) => ({
  name: i.name,
  unit: i.unit,
  trackLots: i.trackLots,
  left: free(i),
  reserved: i.reserved,
  lots: i.lots.map((l) => ({ ...l, quantity: free(l) })).filter((l) => l.quantity > 0),
});
export type FreeItem = ReturnType<typeof onlyFree>;
export const lotOptions = (lots: Lots, unit: string) => [
  none('Elige el lote'),
  ...lots.map((l) => ({
    value: l.id,
    label: [l.code, quantity(l.quantity, unit), l.expiresAt && expiry(l.expiresAt).text.toLowerCase()]
      .filter(Boolean)
      .join(', '),
  })),
];
/** Código que se propone para un lote nuevo: la fecha y, si ya hay uno ese día, un número. */
export const newLotCode = (lots: Lots, date: string) => {
  const base = date.slice(2).replaceAll('-', '');
  let code = base;
  for (let n = 2; lots.some((l) => l.code === code); n++) code = `${base}-${n}`;
  return code;
};

const CATEGORY_HINTS: Record<ItemCategory, string> = {
  insumo: 'Se gasta al usarlo: abono, gasóleo, cuerda… Se puede descontar en una labor.',
  cosecha: 'Lo que recoges y guardas o vendes.',
  material: 'Se usa muchas veces: tijeras, azadas… No se descuenta en las labores.',
};

/** Lo que gasta una labor. */
const inputs = new FormRows('inputs', ['itemId', 'lotId', 'quantity']);
type Line = ReturnType<typeof inputs.read>[number];

/** Abre los formularios de alta y edición desde cualquier pantalla. */
@Injectable({ providedIn: 'root' })
export class Editors {
  private readonly dialog = inject(Dialog);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);
  private readonly farm = inject(Farm);

  /** Devuelve `true` si se ha guardado o borrado. */
  async open<T>(prepare: () => FormSpec<T> | Promise<FormSpec<T>>): Promise<boolean> {
    try {
      const data = await prepare();
      const ref = this.dialog.open<boolean>(FormDialog, { data, ariaLabelledBy: 'form-title' });
      return (await firstValueFrom(ref.closed)) ?? false;
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
      return false;
    }
  }
  async store(path: string, id: string | undefined, data: unknown, method: 'PATCH' | 'PUT' = 'PATCH') {
    await (id ? this.records.send(method, `${path}/${id}`, data) : this.records.send('POST', path, data));
    this.toasts.show(id ? 'Cambios guardados' : 'Guardado');
  }
  remover(path: string, row: { id: string } | undefined, name: string) {
    return row ? { remove: () => this.records.remove(`${path}/${row.id}`, name) } : {};
  }

  farmForm(row?: FarmView) {
    return this.open<FarmInput>(() => ({
      title: row ? 'Editar finca' : 'Nueva finca',
      values: {
        name: row?.name ?? '',
        location: row?.location ?? '',
        design: row?.design ?? '',
        notes: row?.notes ?? '',
      },
      fields: () => [
        { key: 'name', label: 'Nombre' },
        { key: 'location', label: 'Lugar', hint: 'Municipio, partida o paraje.' },
        design('farm', {
          site: this.farm.sites().find((s) => s.id === row?.id),
          text: 'El plano de sus parcelas',
        }),
        { key: 'notes', label: 'Notas', type: 'area' },
      ],
      schema: farmInput,
      save: (data) => this.store('/farms', row?.id, data),
      ...this.remover('/farms', row, `la finca ${row?.name}`),
    }));
  }

  crop(row?: CropView) {
    return this.open<CropInput>(() => ({
      title: row ? 'Editar cultivo' : 'Nuevo cultivo',
      values: {
        name: row?.name ?? '',
        permanent: row?.permanent ?? false,
        varieties: row?.varieties.join('\n') ?? '',
        design: row?.design ?? '',
      },
      fields: (v) => [
        { key: 'name', label: 'Nombre' },
        {
          key: 'permanent',
          label: 'Dura varios años',
          type: 'check',
          hint: 'Olivos, frutales, viña o aromáticas. No se liga a una campaña.',
        },
        {
          key: 'varieties',
          label: 'Variedades',
          type: 'area',
          rows: 5,
          hint: 'Una en cada línea. Quitar una no cambia lo que ya está anotado.',
        },
        design('land', { crop: String(v['name']) || null, text: 'Según el nombre' }),
      ],
      schema: cropInput,
      input: (v) => ({
        ...v,
        varieties: String(v['varieties'])
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
      save: (data) => this.store('/crops', row?.id, data),
      ...this.remover('/crops', row, `el cultivo ${row?.name}`),
    }));
  }

  campaign(row?: CampaignView) {
    return this.open<CampaignInput>(() => ({
      title: row ? 'Editar campaña' : 'Nueva campaña',
      values: {
        name: row?.name ?? '',
        startDate: row?.startDate ?? '',
        endDate: row?.endDate ?? '',
        design: row?.design ?? '',
      },
      fields: () => [
        { key: 'name', label: 'Nombre', hint: 'Por ejemplo, Campaña 2026/27.' },
        { key: 'startDate', label: 'Empieza', type: 'date', half: true },
        { key: 'endDate', label: 'Termina', type: 'date', half: true },
        design('land', { crop: null, text: 'Los cultivos que lleve' }),
      ],
      schema: campaignInput,
      save: (data) => this.store('/campaigns', row?.id, data),
      ...this.remover('/campaigns', row, `la campaña ${row?.name}`),
    }));
  }

  /** Sin parcela, se elige en el formulario. */
  planting(row: PlantingView | undefined, plotId: string, defaults: Values = {}) {
    return this.open<PlantingInput>(async () => {
      const [crops, campaigns] = await Promise.all([
        this.records.get<CropView[]>('/crops'),
        this.records.get<CampaignView[]>('/campaigns'),
      ]);
      const cropOptions = named(crops);
      if (row && !crops.some((c) => c.id === row.cropId))
        cropOptions.push({ value: row.cropId, label: `${row.crop} (archivado)` });
      const open = campaigns.filter((c) => !c.closed);
      return {
        title: row ? 'Editar cultivo de la parcela' : 'Añadir cultivo a la parcela',
        values: {
          plotId,
          cropId: row?.cropId ?? defaults['cropId'] ?? '',
          variety: row?.variety ?? '',
          campaignId: row ? (row.campaignId ?? '') : (defaults['campaignId'] ?? open[0]?.id ?? ''),
          status: row?.status ?? 'active',
          plantedAt: row ? (row.plantedAt ?? '') : todayIso(),
          finishedAt: row?.finishedAt ?? '',
          plantCount: fieldNumber(row?.plantCount ?? null),
          spacing: row?.spacing ?? '',
          notes: row?.notes ?? '',
        },
        change: (key, v) =>
          key === 'status' && v['status'] === 'finished' && !v['finishedAt']
            ? { ...v, finishedAt: todayIso() }
            : v,
        fields: (v) => {
          const crop = crops.find((c) => c.id === v['cropId']);
          const permanent = crop?.permanent ?? (row?.cropId === v['cropId'] && row?.permanent);
          const list: FieldDef[] = [
            {
              key: 'cropId',
              label: 'Cultivo',
              half: true,
              options: [none('Elige un cultivo'), ...cropOptions],
              hint: crops.length ? '' : 'Añade antes los cultivos en la pestaña Cultivos.',
            },
            { key: 'variety', label: 'Variedad', half: true, suggestions: crop?.varieties ?? [] },
            {
              key: 'status',
              label: 'Estado',
              half: true,
              options: options(PLANTING_STATUSES, PLANTING_LABELS),
            },
          ];
          if (!plotId)
            list.unshift({
              key: 'plotId',
              label: 'Parcela',
              options: this.plotOptions('Elige una parcela'),
            });
          if (!permanent)
            list.push({
              key: 'campaignId',
              label: 'Campaña',
              half: true,
              options: [none('Ninguna'), ...named(open)],
            });
          list.push({
            key: 'plantedAt',
            label: v['status'] === 'planned' ? 'Fecha prevista' : 'Sembrado o plantado el',
            type: 'date',
            half: true,
          });
          if (v['status'] === 'finished')
            list.push({ key: 'finishedAt', label: 'Terminado el', type: 'date', half: true });
          if (permanent)
            list.push(
              { key: 'plantCount', label: 'Número de plantas', type: 'decimal', half: true },
              { key: 'spacing', label: 'Marco', half: true, hint: 'Por ejemplo, 6 × 5 m.' },
            );
          return [...list, { key: 'notes', label: 'Notas', type: 'area' }];
        },
        schema: plantingInput,
        save: (data: PlantingInput) => this.store('/plantings', row?.id, data),
        ...this.remover('/plantings', row, `${row?.crop} de esta parcela`),
      };
    });
  }

  task(row?: TaskView, defaults: Values = {}) {
    return this.open<TaskInput>(async () => {
      const people = await this.records.get<PersonView[]>('/people');
      const assignees = named(people);
      if (row?.assigneeId && !people.some((p) => p.id === row.assigneeId))
        assignees.push({ value: row.assigneeId, label: `${row.assignee} (de baja)` });
      return {
        title: row ? 'Editar tarea' : 'Nueva tarea',
        values: {
          title: row?.title ?? '',
          plotId: row ? (row.plotId ?? '') : (this.farm.plotId() ?? ''),
          assigneeId: row?.assigneeId ?? '',
          dueAt: row ? (row.dueAt ?? '') : todayIso(),
          priority: row?.priority ?? 'normal',
          kind: row?.kind ?? '',
          repeat: row?.repeat ?? '',
          notes: row?.notes ?? '',
          ...defaults,
        },
        fields: (v) => [
          { key: 'title', label: 'Qué hay que hacer' },
          {
            key: 'plotId',
            label: 'Parcela',
            half: true,
            options: this.plotOptions('Toda la empresa', row?.plotId, row?.plotName),
          },
          {
            key: 'assigneeId',
            label: 'Responsable',
            half: true,
            options: [none('Sin asignar'), ...assignees],
          },
          { key: 'dueAt', label: 'Fecha', type: 'date', half: true },
          { key: 'priority', label: 'Prioridad', half: true, options: options(PRIORITIES, PRIORITY_LABELS) },
          {
            key: 'repeat',
            label: 'Repetir',
            half: true,
            options: [none('No se repite'), ...options(REPEATS, REPEAT_LABELS)],
            hint: v['repeat'] ? 'Al terminarla se crea la siguiente.' : '',
          },
          {
            key: 'kind',
            label: 'Anotar al terminarla',
            half: true,
            options: [none('Nada'), ...options(ACTIVITY_KINDS, ACTIVITY_LABELS)],
            hint: v['kind'] ? 'Al marcarla como hecha se abrirá el formulario de la labor.' : '',
          },
          { key: 'notes', label: 'Notas', type: 'area' },
        ],
        schema: taskInput,
        save: (data: TaskInput) => this.store('/tasks', row?.id, data, 'PUT'),
        ...this.remover('/tasks', row, 'esta tarea'),
      };
    });
  }

  activity(row?: ActivityView, defaults: Values = {}) {
    return this.open<ActivityInput>(async () => {
      const withCosts = this.session.can('costs.manage');
      const [plantings, items, company] = await Promise.all([
        this.records.get<PlantingView[]>('/plantings'),
        this.records.get<ItemView[]>('/items'),
        withCosts ? this.records.get<OrganizationView>('/organization') : null,
      ]);
      const products = this.products(items, row);
      const stored = row?.stored ?? 0;
      const inPlot = (plotId: unknown) =>
        plantings.filter(
          (p) => p.plotId === plotId && !p.locked && (p.status === 'active' || p.id === row?.plantingId),
        );
      /** Con un solo cultivo en la parcela no hace falta preguntar. */
      const guess = (plotId: unknown) => {
        const list = inPlot(plotId);
        return list.length === 1 ? list[0]!.id : '';
      };
      const plots = this.farm.plots();
      const plotId =
        row?.plotId ?? (defaults['plotId'] || this.farm.plotId() || (plots.length === 1 ? plots[0]!.id : ''));
      const task = !!defaults['taskId'];
      return {
        title: row ? 'Editar labor' : task ? 'Terminar la tarea y anotar la labor' : 'Anotar labor',
        action: task ? 'Terminar y guardar' : 'Guardar',
        values: {
          kind: row?.kind ?? 'labor',
          date: row?.date ?? todayIso(),
          hours: row?.minutes ? fieldNumber(+(row.minutes / 60).toFixed(2)) : '',
          people: fieldNumber(row?.people ?? null),
          ...(withCosts && { hourCost: fieldNumber(row?.cost?.hourCost ?? null) }),
          cubicMeters: row?.liters ? fieldNumber(row.liters / 1000) : '',
          quantity: fieldNumber(row?.quantity ?? null),
          unit: row?.unit ?? '',
          quality: row?.quality ?? '',
          destination: row?.destination ?? '',
          notes: row?.notes ?? '',
          ...defaults,
          plotId,
          plantingId: row ? (row.plantingId ?? '') : guess(plotId),
          ...inputs.write(
            {},
            (row?.inputs ?? []).map((l) => ({
              itemId: l.itemId,
              lotId: l.lotId ?? '',
              quantity: fieldNumber(l.quantity),
            })),
          ),
          store: false,
          'entry.itemId': '',
          'entry.quantity': '',
          'entry.lotCode': '',
          'entry.expiresAt': '',
        },
        change: (key, v) => {
          if (key === 'plotId') return { ...v, plantingId: guess(v['plotId']) };
          if (key === 'kind' && withCosts) return { ...v, hourCost: '' };
          const line = /^inputs\.(\d+)\.itemId$/.exec(key);
          if (line) {
            const lots = products.get(String(v[key]))?.lots ?? [];
            const lotId = lots.length === 1 ? lots[0]!.id : '';
            return inputs.write(v, inputs.read({ ...v, [`inputs.${line[1]}.lotId`]: lotId }));
          }
          if (key === 'store' && v['store']) {
            const crop = plantings.find((p) => p.id === v['plantingId'])?.cropId;
            const fits = items.filter((i) => !v['unit'] || sameUnit(i.unit, String(v['unit'])));
            const item = fits.find((i) => crop && i.cropId === crop);
            return this.entryItem({ ...v, 'entry.itemId': item?.id ?? '' }, item);
          }
          if (key === 'entry.itemId')
            return this.entryItem(
              v,
              items.find((i) => i.id === v[key]),
            );
          return v;
        },
        input: (v) => ({
          ...v,
          // Lo que no es de este tipo de labor puede haberse quedado a medias.
          inputs: ACTIVITY_FIELDS[v['kind'] as ActivityKind].includes('inputs') ? inputs.read(v) : [],
          entry:
            v['store'] && v['kind'] === 'cosecha'
              ? {
                  itemId: v['entry.itemId'],
                  quantity: v['entry.quantity'] || remaining(v['quantity'], stored),
                  lotCode: v['entry.lotCode'],
                  expiresAt: v['entry.expiresAt'],
                }
              : null,
        }),
        fields: (v) => {
          const kind = v['kind'] as ActivityKind;
          const extra = ACTIVITY_FIELDS[kind];
          const crops = inPlot(v['plotId']);
          const list: FieldDef[] = [
            {
              key: 'kind',
              label: 'Tipo',
              half: true,
              options: options(ACTIVITY_KINDS, ACTIVITY_LABELS),
              hint: kind === 'insumo' ? 'Abonos, fitosanitarios y otros.' : '',
            },
            { key: 'date', label: 'Fecha', type: 'date', half: true },
            {
              key: 'plotId',
              label: 'Parcela',
              half: true,
              options: this.plotOptions('Elige una parcela', row?.plotId, row?.plotName),
            },
            {
              key: 'plantingId',
              label: 'Cultivo',
              half: true,
              options: [
                none(crops.length ? 'Toda la parcela' : 'Sin cultivo en curso'),
                ...crops.map((p) => ({
                  value: p.id,
                  label: [p.crop, p.variety, p.campaign].filter(Boolean).join(', '),
                })),
              ],
            },
          ];
          if (extra.includes('water'))
            list.push({ key: 'cubicMeters', label: 'Agua (m³)', type: 'decimal', half: true });
          const used = inputs.read(v);
          if (extra.includes('inputs')) list.push(...this.inputFields(used, products, kind));
          if (extra.includes('quantity') && !(extra.includes('inputs') && used.length))
            list.push(
              { key: 'quantity', label: 'Cantidad', type: 'decimal', half: true },
              { key: 'unit', label: 'Unidad', half: true, suggestions: UNITS },
            );
          if (extra.includes('harvest'))
            list.push(
              { key: 'quality', label: 'Calidad', half: true, suggestions: QUALITIES },
              { key: 'destination', label: 'Destino', half: true, suggestions: DESTINATIONS },
            );
          if (extra.includes('harvest')) list.push(...this.entryFields(v, items, stored));
          list.push({ key: 'hours', label: 'Horas', type: 'decimal', half: true, hint: 'De cada persona.' });
          if (!extra.includes('water'))
            list.push({ key: 'people', label: 'Personas', type: 'decimal', half: true });
          if (withCosts && v['hours'])
            list.push({
              key: 'hourCost',
              label: 'Coste por hora (€)',
              type: 'decimal',
              half: true,
              hint: this.hourHint(kind, company?.hourCost ?? null),
            });
          return [
            ...list,
            {
              key: 'notes',
              label: kind === 'insumo' && !used.length ? 'Qué se aplicó y notas' : 'Notas',
              type: 'area',
            },
          ];
        },
        schema: activityInput,
        save: (data: ActivityInput) => this.store('/activities', row?.id, data, 'PUT'),
        ...this.remover('/activities', row, 'esta labor'),
      };
    });
  }

  private hourHint(kind: ActivityKind, company: number | null) {
    if (!hoursArePaid(kind)) return 'Vacío: las horas de riego no cuentan como trabajo.';
    return company === null
      ? 'De cada persona. El habitual se pone en Empresa.'
      : `De cada persona. Vacío: ${price(company)}, el de la empresa.`;
  }

  /** Lo que una labor puede gastar: lo del almacén, menos las herramientas, y los que ya tenía la labor, aunque se hayan agotado. */
  private products(items: ItemView[], row?: ActivityView) {
    // Una herramienta no se gasta al usarla.
    const rank = { insumo: 0, cosecha: 1, material: 2 };
    const sorted = items
      .filter((i) => i.category !== 'material')
      .sort((a, b) => rank[a.category] - rank[b.category]);
    const all = new Map(sorted.map((i) => [i.id, onlyFree(i)]));
    for (const l of row?.inputs ?? []) {
      const kept = items.find((i) => i.id === l.itemId);
      const item = all.get(l.itemId) ??
        (kept && onlyFree(kept)) ?? {
          name: `${l.item} (archivado)`,
          unit: l.unit,
          trackLots: !!l.lotId,
          left: 0,
          reserved: 0,
          lots: [],
        };
      // Lo que ya gastó esta labor vuelve a estar disponible al corregirla.
      const lots = item.lots.map((x) =>
        x.id === l.lotId ? { ...x, quantity: add(x.quantity, l.quantity) } : x,
      );
      if (l.lotId && !lots.some((x) => x.id === l.lotId))
        lots.push({ id: l.lotId, code: l.lot ?? '', quantity: l.quantity, reserved: 0, expiresAt: null });
      all.set(l.itemId, { ...item, lots, left: add(item.left, l.quantity) });
    }
    return all;
  }
  private inputFields(
    used: Line[],
    products: ReturnType<Editors['products']>,
    kind: ActivityKind,
  ): FieldDef[] {
    if (!products.size) return [];
    const choices = [...products].map(([value, p]) => ({ value, label: p.name }));
    const list = used.flatMap((line, i): FieldDef[] => {
      const product = products.get(line.itemId)!;
      const n = i ? ` ${i + 1}` : '';
      const lot = product.lots.find((l) => l.id === line.lotId);
      return [
        {
          key: `inputs.${i}.itemId`,
          label: `Material${n}`,
          half: true,
          options: [none('Quitar de la lista'), ...choices],
        },
        {
          key: `inputs.${i}.quantity`,
          label: `Cantidad${n} (${product.unit})`,
          type: 'decimal',
          half: true,
          hint: `Hay ${quantity(product.trackLots && lot ? lot.quantity : product.left, product.unit)}${product.reserved ? ' libres' : ''}.`,
        },
        ...(product.trackLots
          ? [{ key: `inputs.${i}.lotId`, label: `Lote${n}`, options: lotOptions(product.lots, product.unit) }]
          : []),
      ];
    });
    return [
      ...list,
      {
        key: `inputs.${used.length}.itemId`,
        label: used.length ? 'Otro material' : 'Material del almacén',
        options: [none(kind === 'insumo' && !used.length ? 'No está en el almacén' : 'Ninguno'), ...choices],
        hint: used.length ? '' : 'Al guardar se descuenta de las existencias.',
      },
    ];
  }

  /** Al elegir artículo se propone un lote y, si falta, la unidad de la cosecha. */
  private entryItem(v: Values, item?: ItemView): Values {
    return {
      ...v,
      unit: v['unit'] || (item?.unit ?? ''),
      destination: v['destination'] || 'Almacén',
      'entry.lotCode': item?.trackLots ? newLotCode(item.lots, String(v['date'])) : '',
    };
  }
  private entryFields(v: Values, items: ItemView[], stored: number): FieldDef[] {
    const unit = String(v['unit'] ?? '');
    const inside = stored ? `Ya han entrado ${quantity(stored, unit)}. ` : '';
    if (!items.length || (stored && !(remaining(v['quantity'], stored) ?? 0))) return [];
    const list: FieldDef[] = [
      {
        key: 'store',
        label: stored ? 'Guardar más en el almacén' : 'Guardar en el almacén',
        type: 'check',
        hint: `${inside}Suma la cosecha a las existencias.`,
      },
    ];
    if (!v['store']) return list;
    const fits = items.filter((i) => !unit || sameUnit(i.unit, unit) || i.id === v['entry.itemId']);
    list.push(
      {
        key: 'entry.itemId',
        label: 'Artículo',
        half: true,
        options: [
          none('Elige un artículo'),
          ...fits.map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` })),
        ],
        hint: fits.length ? '' : `No hay artículos en ${unit}. Se crean en Almacén.`,
      },
      {
        key: 'entry.quantity',
        label: 'Cuánto se guarda',
        type: 'decimal',
        half: true,
        hint: stored ? 'Vacío: todo lo que falta.' : 'Vacío: toda la cosecha.',
      },
    );
    if (items.find((i) => i.id === v['entry.itemId'])?.trackLots)
      list.push(
        { key: 'entry.lotCode', label: 'Lote', half: true, hint: 'Si ya existe, se suma a ese lote.' },
        { key: 'entry.expiresAt', label: 'Caduca el', type: 'date', half: true, hint: 'Opcional.' },
      );
    return list;
  }

  item(row?: ItemView, category: ItemCategory = 'insumo') {
    return this.open<ItemInput>(async () => {
      const crops = await this.records.get<CropView[]>('/crops');
      const cropOptions = named(crops);
      if (row?.cropId && !crops.some((c) => c.id === row.cropId))
        cropOptions.push({ value: row.cropId, label: `${row.crop} (archivado)` });
      return {
        title: row ? 'Editar artículo' : 'Nuevo artículo',
        values: {
          name: row?.name ?? '',
          category: row?.category ?? category,
          unit: row?.unit ?? '',
          min: row?.min ? fieldNumber(row.min) : '',
          unitCost: fieldNumber(row?.unitCost ?? null),
          cropId: row?.cropId ?? '',
          trackLots: row?.trackLots ?? false,
          design: row?.design ?? '',
          notes: row?.notes ?? '',
        },
        fields: (v) => {
          const list: FieldDef[] = [
            { key: 'name', label: 'Nombre' },
            {
              key: 'category',
              label: 'Categoría',
              half: true,
              options: options(ITEM_CATEGORIES, ITEM_CATEGORY_LABELS),
              hint: CATEGORY_HINTS[v['category'] as ItemCategory],
            },
            {
              key: 'unit',
              label: 'Unidad',
              half: true,
              suggestions: UNITS,
              hint: row?.used ? 'Ya tiene movimientos: no se puede cambiar.' : 'En la que lo cuentas: kg, l…',
            },
            {
              key: 'min',
              label: 'Avisar si baja de',
              type: 'decimal',
              half: true,
              hint: 'Vacío: sin aviso.',
            },
            {
              key: 'unitCost',
              label: 'Coste medio por unidad (€)',
              type: 'decimal',
              half: true,
              hint: 'Se recalcula con cada compra. Cambiarlo no altera lo ya gastado.',
            },
          ];
          if (v['category'] === 'cosecha' || v['cropId'])
            list.push({
              key: 'cropId',
              label: 'Cultivo',
              options: [none('Ninguno'), ...cropOptions],
              hint: 'Se propondrá este artículo al guardar una cosecha de ese cultivo.',
            });
          if (!row?.used)
            list.push({
              key: 'trackLots',
              label: 'Llevar por lotes',
              type: 'check',
              hint: 'Cada entrada lleva un código, para saber de dónde viene y cuándo caduca.',
            });
          list.push(
            design('goods', {
              good: {
                name: String(v['name']),
                category: v['category'] as ItemCategory,
                unit: String(v['unit']),
                crop: cropOptions.find((c) => c.value && c.value === v['cropId'])?.label ?? null,
              },
              text: 'Según la categoría, la unidad y el cultivo',
            }),
          );
          return [...list, { key: 'notes', label: 'Notas', type: 'area' }];
        },
        schema: itemInput,
        save: (data: ItemInput) => this.store('/items', row?.id, data),
        ...(!row?.used && this.remover('/items', row, `el artículo ${row?.name}`)),
      };
    });
  }

  movement(fixed?: ItemView, kind: MovementKind = 'entrada') {
    return this.open<MovementInput>(async () => {
      const items = fixed ? [fixed] : await this.records.get<ItemView[]>('/items');
      const chosen = (v: Values) => items.find((i) => i.id === v['itemId']);
      /** Propone el lote: uno nuevo si entra producto, el único que haya si sale. */
      const suggest = (v: Values): Values => {
        const lots = chosen(v)?.trackLots ? chosen(v)!.lots : [];
        return {
          ...v,
          lotId: lots.length === 1 ? lots[0]!.id : '',
          lotCode: chosen(v)?.trackLots ? newLotCode(lots, String(v['date'])) : '',
        };
      };
      const titles = { entrada: 'Entrada', salida: 'Salida', ajuste: 'Corregir existencias' };
      return {
        title: fixed ? `${titles[kind]}: ${fixed.name}` : 'Anotar movimiento',
        values: suggest({
          itemId: fixed?.id ?? '',
          kind,
          quantity: '',
          date: todayIso(),
          reason: '',
          expiresAt: '',
          unitCost: '',
        }),
        change: (key, v) => (key === 'itemId' ? suggest(v) : v),
        fields: (v) => {
          const item = chosen(v);
          const now = v['kind'] as MovementKind;
          const unit = item ? ` (${item.unit})` : '';
          // Al corregir se escribe lo que hay de verdad, también lo reservado.
          const lots = item ? (now === 'ajuste' ? item.lots : onlyFree(item).lots) : [];
          const lot = item?.lots.find((l) => l.id === v['lotId']);
          const row = lot ?? item;
          const reserved = row?.reserved ? `, ${quantity(row.reserved, item!.unit)} en pedidos` : '';
          const left = !row ? 0 : now === 'ajuste' ? row.quantity : free(row);
          const list: FieldDef[] = [];
          if (!fixed)
            list.push(
              {
                key: 'kind',
                label: 'Tipo',
                half: true,
                options: options(MOVEMENT_KINDS, MOVEMENT_LABELS),
              },
              {
                key: 'itemId',
                label: 'Artículo',
                half: true,
                options: [none('Elige un artículo'), ...named(items)],
              },
            );
          if (item?.trackLots && now !== 'entrada')
            list.push({ key: 'lotId', label: 'Lote', options: lotOptions(lots, item.unit) });
          list.push(
            {
              key: 'quantity',
              label: now === 'ajuste' ? `Cantidad que hay de verdad${unit}` : `Cantidad${unit}`,
              type: 'decimal',
              half: true,
              hint:
                item && (now !== 'entrada' || !item.trackLots)
                  ? `${now === 'ajuste' ? 'Ahora constan' : 'Hay'} ${quantity(left, item.unit)}${now === 'salida' && reserved ? ' libres' : ''}${now === 'entrada' ? '' : reserved}.`
                  : '',
            },
            { key: 'date', label: 'Fecha', type: 'date', half: true },
          );
          if (item?.trackLots && now === 'entrada')
            list.push(
              { key: 'lotCode', label: 'Lote', half: true, hint: 'Si ya existe, se suma a ese lote.' },
              { key: 'expiresAt', label: 'Caduca el', type: 'date', half: true, hint: 'Opcional.' },
            );
          if (now === 'entrada')
            list.push({
              key: 'unitCost',
              label: item ? `Precio por ${item.unit} (€)` : 'Precio por unidad (€)',
              type: 'decimal',
              hint:
                item && item.unitCost !== null
                  ? `Vacío: ${price(item.unitCost)}, el coste medio de ahora.`
                  : 'Opcional.',
            });
          return [...list, { key: 'reason', label: 'Motivo', suggestions: REASONS[now] }];
        },
        schema: movementInput,
        save: (data: MovementInput) => this.store('/movements', undefined, data),
      };
    });
  }

  lot(row: LotView) {
    return this.open<LotInput>(() => ({
      title: `Editar lote de ${row.item}`,
      values: { code: row.code, expiresAt: row.expiresAt ?? '', notes: row.notes ?? '' },
      fields: () => [
        { key: 'code', label: 'Código', half: true },
        { key: 'expiresAt', label: 'Caduca el', type: 'date', half: true },
        { key: 'notes', label: 'Notas', type: 'area' },
      ],
      schema: lotInput,
      save: (data) => this.store('/lots', row.id, data),
    }));
  }

  openTask(task: TaskView) {
    this.dialog.open(TaskSheet, { data: task, ariaLabelledBy: 'task-title' });
  }

  /** Termina o reabre una tarea. Si pide anotar una labor, abre antes su formulario. */
  async toggle(task: TaskView) {
    if (task.status === 'done') return this.farm.setTask(task, 'pending');
    if (task.kind && !task.activityId && this.session.can('activities.register'))
      return void (await this.finishWithActivity(task));
    return this.farm.setTask(task, 'done');
  }
  finishWithActivity(task: TaskView) {
    return this.activity(undefined, {
      taskId: task.id,
      kind: task.kind ?? 'labor',
      plotId: task.plotId ?? '',
      notes: task.title,
    });
  }

  /** Parcelas para elegir, por finca; la de la ficha también, aunque se haya archivado. */
  plotOptions(empty: string, id?: string | null, name?: string | null) {
    const list: Option[] = this.farm
      .sites()
      .flatMap((s) =>
        s.plots.map((p) => ({ value: p.id, label: p.name, ...(this.farm.many() && { group: s.name }) })),
      );
    if (id && !list.some((p) => p.value === id)) list.push({ value: id, label: `${name} (archivada)` });
    return [none(empty), ...list];
  }
}
