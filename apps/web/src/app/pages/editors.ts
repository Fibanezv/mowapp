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
  type PersonView,
  PLANTING_LABELS,
  PLANTING_STATUSES,
  type PlantingInput,
  plantingInput,
  type PlantingView,
  type PlotView,
  PRIORITIES,
  PRIORITY_LABELS,
  REPEAT_LABELS,
  REPEATS,
  type TaskInput,
  taskInput,
  type TaskView,
} from '@mowapp/shared';
import { firstValueFrom } from 'rxjs';
import { Farm } from '../core/farm';
import { fieldNumber, todayIso } from '../core/format';
import { Records } from '../core/records';
import { Session } from '../core/session';
import { apiMessage } from '../ui/form';
import { type FieldDef, FormDialog, type FormSpec, type Values } from '../ui/form-dialog';
import { Toasts } from '../ui/toasts';
import { TaskSheet } from './task-sheet';

const options = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  keys.map((value) => ({ value: value as string, label: labels[value] }));
const named = (rows: { id: string; name: string }[]) => rows.map((r) => ({ value: r.id, label: r.name }));
const none = (label: string) => ({ value: '', label });

const UNITS = ['kg', 't', 'l', 'cajas', 'sacos', 'unidades'];
const QUALITIES = ['Extra', 'Primera', 'Segunda', 'Destrío'];
const DESTINATIONS = ['Almacén', 'Cooperativa', 'Venta directa', 'Consumo propio'];

/** Abre los formularios de alta y edición desde cualquier pantalla. */
@Injectable({ providedIn: 'root' })
export class Editors {
  private readonly dialog = inject(Dialog);
  private readonly records = inject(Records);
  private readonly toasts = inject(Toasts);
  private readonly session = inject(Session);
  private readonly farm = inject(Farm);

  /** Devuelve `true` si se ha guardado o borrado. */
  private async open<T>(prepare: () => FormSpec<T> | Promise<FormSpec<T>>): Promise<boolean> {
    try {
      const data = await prepare();
      const ref = this.dialog.open<boolean>(FormDialog, { data, ariaLabelledBy: 'form-title' });
      return (await firstValueFrom(ref.closed)) ?? false;
    } catch (error) {
      this.toasts.show(apiMessage(error), 'error');
      return false;
    }
  }
  private async store(
    path: string,
    id: string | undefined,
    data: unknown,
    method: 'PATCH' | 'PUT' = 'PATCH',
  ) {
    await (id ? this.records.send(method, `${path}/${id}`, data) : this.records.send('POST', path, data));
    this.toasts.show(id ? 'Cambios guardados' : 'Guardado');
  }
  private remover(path: string, row: { id: string } | undefined, name: string) {
    return row ? { remove: () => this.records.remove(`${path}/${row.id}`, name) } : {};
  }

  farmForm(row?: FarmView) {
    return this.open<FarmInput>(() => ({
      title: row ? 'Editar finca' : 'Nueva finca',
      values: { name: row?.name ?? '', location: row?.location ?? '', notes: row?.notes ?? '' },
      fields: () => [
        { key: 'name', label: 'Nombre' },
        { key: 'location', label: 'Lugar', hint: 'Municipio, partida o paraje.' },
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
      },
      fields: () => [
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
      values: { name: row?.name ?? '', startDate: row?.startDate ?? '', endDate: row?.endDate ?? '' },
      fields: () => [
        { key: 'name', label: 'Nombre', hint: 'Por ejemplo, Campaña 2026/27.' },
        { key: 'startDate', label: 'Empieza', type: 'date', half: true },
        { key: 'endDate', label: 'Termina', type: 'date', half: true },
      ],
      schema: campaignInput,
      save: (data) => this.store('/campaigns', row?.id, data),
      ...this.remover('/campaigns', row, `la campaña ${row?.name}`),
    }));
  }

  planting(row: PlantingView | undefined, plotId: string) {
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
          cropId: row?.cropId ?? '',
          variety: row?.variety ?? '',
          campaignId: row ? (row.campaignId ?? '') : (open[0]?.id ?? ''),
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
            options: this.plotOptions('Toda la finca', row?.plotId, row?.plotName),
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
      const plantings = await this.records.get<PlantingView[]>('/plantings');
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
          cubicMeters: row?.liters ? fieldNumber(row.liters / 1000) : '',
          quantity: fieldNumber(row?.quantity ?? null),
          unit: row?.unit ?? '',
          quality: row?.quality ?? '',
          destination: row?.destination ?? '',
          notes: row?.notes ?? '',
          ...defaults,
          plotId,
          plantingId: row ? (row.plantingId ?? '') : guess(plotId),
        },
        change: (key, v) => (key === 'plotId' ? { ...v, plantingId: guess(v['plotId']) } : v),
        fields: (v) => {
          const kind = v['kind'] as ActivityKind;
          const extra = ACTIVITY_FIELDS[kind];
          const crops = inPlot(v['plotId']);
          const list: FieldDef[] = [
            { key: 'kind', label: 'Tipo', half: true, options: options(ACTIVITY_KINDS, ACTIVITY_LABELS) },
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
          if (extra.includes('quantity'))
            list.push(
              { key: 'quantity', label: 'Cantidad', type: 'decimal', half: true },
              { key: 'unit', label: 'Unidad', half: true, suggestions: UNITS },
            );
          if (extra.includes('harvest'))
            list.push(
              { key: 'quality', label: 'Calidad', half: true, suggestions: QUALITIES },
              { key: 'destination', label: 'Destino', half: true, suggestions: DESTINATIONS },
            );
          list.push({ key: 'hours', label: 'Horas', type: 'decimal', half: true, hint: 'De cada persona.' });
          if (!extra.includes('water'))
            list.push({ key: 'people', label: 'Personas', type: 'decimal', half: true });
          return [
            ...list,
            { key: 'notes', label: kind === 'insumo' ? 'Producto y notas' : 'Notas', type: 'area' },
          ];
        },
        schema: activityInput,
        save: (data: ActivityInput) => this.store('/activities', row?.id, data, 'PUT'),
        ...this.remover('/activities', row, 'esta labor'),
      };
    });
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

  private plotOptions(empty: string, id?: string | null, name?: string | null) {
    const list = named(this.farm.plots() as PlotView[]);
    if (id && !list.some((p) => p.value === id)) list.push({ value: id, label: `${name} (archivada)` });
    return [none(empty), ...list];
  }
}
