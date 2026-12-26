/**
 * Explotación ficticia para desarrollo. Es determinista: siempre genera los mismos datos
 * con fechas relativas a hoy. Solo se ejecuta contra la base local.
 */
import { lineCents } from '@mowapp/shared';
import { hashPassword } from '../src/common/passwords.js';
import { databaseUrl, isProduction } from '../src/env.js';
import { createPrisma } from '../src/common/prisma.service.js';

const host = new URL(databaseUrl()).hostname;
if (isProduction() || !['127.0.0.1', 'localhost', 'mysql'].includes(host)) {
  throw new Error('Los datos de ejemplo solo se cargan en una base local');
}

/** Personas de ejemplo, solo para desarrollo. Todas entran con la misma contraseña. */
const DEMO_PASSWORD = 'finca-de-ejemplo';
const PEOPLE = [
  ['Elena Soler', 'propietaria@ejemplo.test', 'owner'],
  ['Marcos Vidal', 'gestion@ejemplo.test', 'manager'],
  ['Nuria Pons', 'campo@ejemplo.test', 'worker'],
  ['Iván Roca', 'ventas@ejemplo.test', 'sales'],
  ['Carla Mas', 'consulta@ejemplo.test', 'viewer'],
] as const;

/** Euros por hora de trabajo. */
const HOUR_COST = 14.5;

const db = createPrisma();
const DAY = 86_400_000;
const today = new Date(new Date().toISOString().slice(0, 10));
const daysAgo = (n: number) => new Date(today.getTime() - n * DAY);

let seed = 20261;
const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const between = (a: number, b: number) => a + random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;

/** Plano en decenas de metros; se convierte a longitud y latitud. */
const ORIGIN = { lon: -0.822, lat: 40.152 };
const M_LAT = 110_574;
const M_LON = 111_320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const toLonLat = ([x, y]: number[]) => [
  +(ORIGIN.lon + ((x ?? 0) * 10) / M_LON).toFixed(6),
  +(ORIGIN.lat - ((y ?? 0) * 10) / M_LAT).toFixed(6),
];
const areaHa = (points: number[][]) =>
  Math.abs(
    points.reduce((sum, [x = 0, y = 0], i) => {
      const [nx = 0, ny = 0] = points[(i + 1) % points.length] ?? [];
      return sum + x * ny - nx * y;
    }, 0) / 2,
  ) / 100;

const CROPS = [
  ['Encina micorrizada', true, ['Trufa negra']],
  ['Almendro', true, ['Vairo', 'Lauranne', 'Guara']],
  ['Lavandín', true, ['Super', 'Grosso']],
  ['Viña', true, ['Garnacha', 'Tempranillo']],
  ['Trigo blando', false, ['Marius', 'Filón']],
  ['Cebada', false, ['Meseta', 'Hispanic']],
  ['Hortícolas', false, []],
] as const;

const PLOTS = [
  {
    name: 'Carrascal Alto',
    irrigation: 'aspersion',
    crop: 'Encina micorrizada',
    variety: 'Trufa negra',
    since: 4300,
    pts: [
      [2, 5],
      [16, 1],
      [34, 0],
      [37, 25],
      [22, 29],
      [5, 30],
    ],
  },
  {
    name: 'La Umbría',
    irrigation: 'aspersion',
    crop: 'Encina micorrizada',
    variety: 'Trufa negra',
    since: 1500,
    pts: [
      [36, 0],
      [50, 3],
      [62, 3],
      [59, 22],
      [39, 25],
    ],
  },
  {
    name: 'Los Almendros',
    irrigation: 'goteo',
    crop: 'Almendro',
    variety: 'Vairo',
    since: 2900,
    pts: [
      [64, 3],
      [82, 4],
      [97, 9],
      [94, 30],
      [61, 22],
    ],
  },
  {
    name: 'El Llano',
    irrigation: 'secano',
    crop: 'Trigo blando',
    variety: 'Marius',
    since: 50,
    pts: [
      [5, 32],
      [22, 31],
      [37, 27],
      [42, 52],
      [25, 59],
      [3, 50],
    ],
  },
  {
    name: 'Lavandar',
    irrigation: 'secano',
    crop: 'Lavandín',
    variety: 'Super',
    since: 1200,
    pts: [
      [39, 27],
      [59, 24],
      [66, 44],
      [44, 52],
    ],
  },
  {
    name: 'Viña Vieja',
    irrigation: 'secano',
    crop: 'Viña',
    variety: 'Garnacha',
    since: 9000,
    pts: [
      [61, 24],
      [94, 32],
      [90, 50],
      [68, 44],
    ],
  },
  {
    name: 'La Hoya',
    irrigation: 'secano',
    crop: 'Cebada',
    variety: 'Meseta',
    since: 45,
    pts: [
      [27, 60],
      [43, 54],
      [66, 46],
      [72, 62],
      [41, 67],
    ],
  },
  {
    name: 'Huerto de Casa',
    irrigation: 'goteo',
    crop: 'Hortícolas',
    variety: null,
    since: 200,
    pts: [
      [68, 46],
      [90, 52],
      [87, 65],
      [74, 62],
    ],
  },
];

async function reset() {
  await db.orderReturnLine.deleteMany();
  await db.orderReturn.deleteMany();
  await db.purchaseLine.deleteMany();
  // Las anulaciones, antes que los movimientos que anulan.
  await db.stockMovement.deleteMany({ where: { reversesId: { not: null } } });
  await db.stockMovement.deleteMany();
  await db.purchase.deleteMany();
  await db.expense.deleteMany();
  await db.supplier.deleteMany();
  await db.paymentRecord.deleteMany();
  await db.orderLine.deleteMany();
  await db.lot.deleteMany();
  await db.salesOrder.deleteMany();
  await db.orderCounter.deleteMany();
  await db.customer.deleteMany();
  await db.inventoryItem.deleteMany();
  await db.activity.deleteMany();
  await db.task.deleteMany();
  await db.planting.deleteMany();
  await db.campaign.deleteMany();
  await db.crop.deleteMany();
  await db.plot.deleteMany();
  await db.farm.deleteMany();
  await db.auditEvent.deleteMany();
  await db.loginAttempt.deleteMany();
  await db.loginSession.deleteMany();
  await db.membership.deleteMany();
  await db.user.deleteMany();
  await db.organization.deleteMany();
}

async function main() {
  await reset();
  const org = await db.organization.create({ data: { name: 'Agrícola Los Quejigos', hourCost: HOUR_COST } });
  const organizationId = org.id;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const people = new Map<string, string>();
  for (const [name, email, role] of PEOPLE) {
    const member = await db.membership.create({
      data: {
        role,
        organization: { connect: { id: organizationId } },
        user: { create: { name, email, passwordHash } },
      },
    });
    people.set(role, member.userId);
  }
  // La campaña agrícola empieza el 1 de septiembre.
  const year = today.getUTCFullYear() - (today.getUTCMonth() < 8 ? 1 : 0);
  const campaignOf = (from: number, closed: boolean) =>
    db.campaign.create({
      data: {
        organizationId,
        name: `Campaña ${from}/${String(from + 1).slice(2)}`,
        startDate: new Date(Date.UTC(from, 8, 1)),
        endDate: new Date(Date.UTC(from + 1, 7, 31)),
        closedAt: closed ? new Date(Date.UTC(from + 1, 8, 5)) : null,
      },
    });
  const campaign = await campaignOf(year, false);
  const previous = await campaignOf(year - 1, true);

  const farms = new Map<string, string>();
  for (const [name, location] of [
    ['El Quejigar', 'Partida del Monte'],
    ['Las Vegas', 'Junto al río'],
  ] as const)
    farms.set(name, (await db.farm.create({ data: { organizationId, name, location } })).id);
  const crops = new Map<string, string>();
  for (const [name, permanent, varieties] of CROPS)
    crops.set(
      name,
      (await db.crop.create({ data: { organizationId, name, permanent, varieties: [...varieties] } })).id,
    );
  const permanentCrops = new Set<string>(CROPS.filter((c) => c[1]).map((c) => c[0]));

  const plots: { id: string; planting: string; name: string }[] = [];
  for (const p of PLOTS) {
    const ring = [...p.pts, p.pts[0] ?? []].map(toLonLat);
    const cx = p.pts.reduce((s, v) => s + (v[0] ?? 0), 0) / p.pts.length;
    const cy = p.pts.reduce((s, v) => s + (v[1] ?? 0), 0) / p.pts.length;
    const [lon = 0, lat = 0] = toLonLat([cx, cy]);
    const plot = await db.plot.create({
      data: {
        organizationId,
        name: p.name,
        farmId: farms.get(p.pts[0]![1]! < 25 ? 'El Quejigar' : 'Las Vegas') ?? null,
        locationName: 'Paraje de ejemplo',
        irrigation: p.irrigation,
        areaHa: areaHa(p.pts).toFixed(4),
        centroidLat: lat,
        centroidLon: lon,
        polygon: { type: 'Polygon', coordinates: [ring] },
        plantings: {
          create: {
            organizationId,
            campaignId: permanentCrops.has(p.crop) ? null : campaign.id,
            cropId: crops.get(p.crop)!,
            variety: p.variety,
            plantedAt: daysAgo(p.since),
          },
        },
      },
      include: { plantings: true },
    });
    plots.push({ id: plot.id, name: p.name, planting: plot.plantings[0]?.id ?? '' });
  }
  // Lo que hubo el año pasado en las parcelas que rotan.
  for (const [plot, crop, variety] of [
    ['El Llano', 'Cebada', 'Meseta'],
    ['La Hoya', 'Trigo blando', 'Marius'],
  ] as const)
    await db.planting.create({
      data: {
        organizationId,
        plotId: plots.find((p) => p.name === plot)!.id,
        cropId: crops.get(crop)!,
        campaignId: previous.id,
        variety,
        status: 'finished',
        plantedAt: new Date(Date.UTC(year - 1, 10, 4)),
        finishedAt: new Date(Date.UTC(year, 6, 12)),
      },
    });
  const at = (name: string) => plots.find((p) => p.name === name) ?? (plots[0] as (typeof plots)[number]);

  type Act = {
    plot: string;
    kind: string;
    day: number;
    minutes?: number;
    liters?: number;
    qty?: number;
    unit?: string;
    notes: string;
  };
  const acts: Act[] = [];
  const monthOf = (day: number) => daysAgo(day).getUTCMonth() + 1;
  for (let day = 1; day < 362; day++) {
    const m = monthOf(day);
    const chance = (p: number) => random() < p;
    if (m >= 5 && m <= 9) {
      if (chance(0.3))
        acts.push({
          plot: pick(['Carrascal Alto', 'La Umbría']),
          kind: 'riego',
          day,
          minutes: 60,
          liters: Math.round(between(9, 24)) * 1000,
          notes: 'Riego por microaspersión',
        });
      if (chance(0.35))
        acts.push({
          plot: 'Huerto de Casa',
          kind: 'riego',
          day,
          minutes: 30,
          liters: Math.round(between(2, 5)) * 1000,
          notes: 'Goteo',
        });
      if (chance(0.1))
        acts.push({
          plot: 'Los Almendros',
          kind: 'riego',
          day,
          minutes: 45,
          liters: Math.round(between(8, 15)) * 1000,
          notes: 'Riego de apoyo',
        });
    }
    if ((m === 12 || m <= 3) && chance(0.42))
      acts.push({
        plot: pick(['Carrascal Alto', 'Carrascal Alto', 'La Umbría']),
        kind: 'cosecha',
        day,
        minutes: Math.round(between(90, 220)),
        qty: +between(0.4, 2.6).toFixed(2),
        unit: 'kg',
        notes: 'Búsqueda con perro',
      });
    if (m === 7 && chance(0.12))
      acts.push({
        plot: pick(['El Llano', 'La Hoya']),
        kind: 'cosecha',
        day,
        minutes: 300,
        qty: Math.round(between(4000, 9000)),
        unit: 'kg',
        notes: 'Siega',
      });
    if (m === 9 && chance(0.12))
      acts.push({
        plot: 'Viña Vieja',
        kind: 'cosecha',
        day,
        minutes: 420,
        qty: Math.round(between(700, 1500)),
        unit: 'kg',
        notes: 'Vendimia',
      });
    if (m >= 6 && m <= 9 && chance(0.15))
      acts.push({
        plot: 'Huerto de Casa',
        kind: 'cosecha',
        day,
        minutes: 60,
        qty: Math.round(between(8, 35)),
        unit: 'kg',
        notes: 'Recolección semanal',
      });
    if (chance(0.17))
      acts.push({
        plot: pick(PLOTS).name,
        kind: 'labor',
        day,
        minutes: Math.round(between(2, 14)) * 30,
        notes: pick([
          'Desbroce entre líneas',
          'Poda de formación',
          'Revisión de vallado',
          'Pase de cultivador',
          'Escarda manual',
        ]),
      });
    if ((m === 3 || m === 4 || m === 10) && chance(0.15))
      acts.push({
        plot: pick(['El Llano', 'La Hoya', 'Los Almendros']),
        kind: 'insumo',
        day,
        minutes: 90,
        qty: Math.round(between(10, 40)) * 10,
        unit: 'kg',
        notes: 'Abonado de fondo',
      });
    if (chance(0.03))
      acts.push({
        plot: pick(PLOTS).name,
        kind: 'incidencia',
        day,
        notes: pick(['Daños de jabalí en el vallado', 'Fuga en un ramal de riego', 'Pedrisco leve']),
      });
  }
  // Las cosechas recientes de trufa que alimentan los lotes siempre existen.
  const lots = [
    {
      code: 'TR-2601',
      plot: 'Carrascal Alto',
      day: 19,
      qty: 6.4,
      sales: [
        ['Restaurante La Era', 2.5, 15],
        ['Mercado Central', 1.8, 12],
        ['Trufas del Norte', 1.2, 8],
      ],
    },
    { code: 'TR-2602', plot: 'La Umbría', day: 11, qty: 3.2, sales: [['Trufas del Norte', 2, 6]] },
    { code: 'TR-2603', plot: 'Carrascal Alto', day: 4, qty: 4.8, sales: [['Restaurante La Era', 1.5, 2]] },
  ] as const;

  await db.activity.createMany({
    data: acts.map((a) => ({
      organizationId,
      plotId: at(a.plot).id,
      plantingId: at(a.plot).planting,
      kind: a.kind,
      performedAt: daysAgo(a.day),
      durationMinutes: a.minutes ?? null,
      hourCost: a.minutes && a.kind !== 'riego' ? HOUR_COST : null,
      waterLiters: a.liters ?? null,
      quantity: a.qty ?? null,
      quantityUnit: a.unit ?? null,
      quality: a.kind === 'cosecha' && a.notes === 'Búsqueda con perro' ? 'Extra' : null,
      destination: a.kind === 'cosecha' && a.unit === 'kg' && (a.qty ?? 0) > 500 ? 'Cooperativa' : null,
      createdById: people.get('worker')!,
      notes: a.notes,
    })),
  });

  const tasks: [string, string | null, number, string, string, string?, string?][] = [
    ['Buscar trufa con Lola', 'Carrascal Alto', 0, 'high', 'in_progress', 'cosecha', 'weekly'],
    ['Reparar vallado norte', 'La Umbría', -2, 'high', 'pending', 'labor'],
    ['Podar las primeras veinte cepas', 'Viña Vieja', 0, 'normal', 'pending', 'labor'],
    ['Pedir analítica de suelo', 'La Hoya', 1, 'normal', 'pending'],
    ['Llevar pedido a Restaurante La Era', null, 2, 'normal', 'pending'],
    ['Revisar goteros antes de la helada', 'Huerto de Casa', 3, 'low', 'pending'],
    ['Tratamiento de invierno', 'Los Almendros', 6, 'normal', 'pending', 'insumo'],
    ['Limpiar destilador', 'Lavandar', 9, 'low', 'pending'],
    ['Afilar tijeras y serruchos', null, -1, 'low', 'done'],
  ];
  await db.task.createMany({
    data: tasks.map(([title, plot, inDays, priority, status, kind, repeat]) => ({
      organizationId,
      title,
      plotId: plot ? at(plot).id : null,
      dueAt: daysAgo(-inDays),
      priority,
      status,
      kind: kind ?? null,
      repeat: repeat ?? null,
      assigneeId: people.get(plot ? 'worker' : 'manager')!,
      completedAt: status === 'done' ? daysAgo(1) : null,
    })),
  });

  type Stock = {
    name: string;
    category: string;
    unit: string;
    quantity: number;
    min: number;
    cost?: number;
    crop?: string;
    lot?: { code: string; expires: number };
  };
  const stock: Stock[] = [
    { name: 'Gasóleo agrícola', category: 'insumo', unit: 'l', quantity: 640, min: 200, cost: 0.985 },
    { name: 'Abono orgánico', category: 'insumo', unit: 'kg', quantity: 500, min: 500, cost: 0.42 },
    {
      name: 'Cobre 50 %',
      category: 'insumo',
      unit: 'kg',
      quantity: 18,
      min: 10,
      cost: 11.6,
      lot: { code: 'CU-118', expires: 420 },
    },
    { name: 'Cajas de campo', category: 'material', unit: 'unidades', quantity: 85, min: 0, cost: 3.2 },
    { name: 'Trigo a granel', category: 'cosecha', unit: 't', quantity: 14.2, min: 0, crop: 'Trigo blando' },
    { name: 'Aceite de lavandín', category: 'cosecha', unit: 'l', quantity: 22, min: 5, crop: 'Lavandín' },
  ];
  const items = new Map<string, string>();
  const manager = people.get('manager')!;
  for (const s of stock) {
    const { name, category, unit, quantity } = s;
    const item = await db.inventoryItem.create({
      data: {
        organizationId,
        name,
        category,
        unit,
        quantity,
        minQuantity: s.min,
        unitCost: s.cost ?? null,
        cropId: s.crop ? crops.get(s.crop)! : null,
        trackLots: !!s.lot,
      },
    });
    const lot = s.lot
      ? await db.lot.create({
          data: {
            organizationId,
            itemId: item.id,
            code: s.lot.code,
            quantity,
            expiresAt: daysAgo(-s.lot.expires),
            createdAt: daysAgo(90),
          },
        })
      : null;
    await db.stockMovement.create({
      data: {
        organizationId,
        itemId: item.id,
        lotId: lot?.id ?? null,
        kind: 'entrada',
        delta: quantity,
        unitCost: s.cost ?? null,
        reason: 'Existencias iniciales',
        performedAt: daysAgo(90),
        createdAt: daysAgo(90),
        createdById: manager,
      },
    });
    items.set(name, item.id);
  }
  // Un abonado reciente que ya ha descontado su producto.
  const compost = items.get('Abono orgánico')!;
  await db.activity.create({
    data: {
      organizationId,
      plotId: at('Los Almendros').id,
      plantingId: at('Los Almendros').planting,
      kind: 'insumo',
      performedAt: daysAgo(5),
      durationMinutes: 120,
      hourCost: HOUR_COST,
      createdById: people.get('worker')!,
      notes: 'Abonado de invierno',
      movements: {
        create: {
          organizationId,
          itemId: compost,
          kind: 'salida',
          delta: -120,
          unitCost: 0.42,
          reason: 'Tratamiento en Los Almendros',
          performedAt: daysAgo(5),
          createdAt: daysAgo(5),
          createdById: people.get('worker')!,
        },
      },
    },
  });
  await db.inventoryItem.update({ where: { id: compost }, data: { quantity: 380 } });

  const suppliers = new Map<string, string>();
  for (const [name, more] of [
    ['Agrocomercial La Vega', { taxId: 'B00000003', phone: '600 000 003', email: 'ventas@ejemplo.test' }],
    ['Taller Hermanos Ruiz', { phone: '600 000 004' }],
    ['Combustibles del Alto', { taxId: 'B00000004' }],
  ] as const)
    suppliers.set(name, (await db.supplier.create({ data: { organizationId, name, ...more } })).id);
  // Una compra que ya está en el almacén, con sus portes, y otra por recibir.
  const copper = { itemId: items.get('Cobre 50 %')!, kind: 'entrada' };
  const arrived = await db.stockMovement.findFirstOrThrow({ where: copper });
  await db.purchase.create({
    data: {
      organizationId,
      supplierId: suppliers.get('Agrocomercial La Vega')!,
      status: 'received',
      date: daysAgo(90),
      receivedAt: daysAgo(90),
      reference: 'A-1042',
      totalCents: 22_080,
      idempotencyKey: 'ejemplo-1',
      requestHash: '',
      createdById: manager,
      movements: { connect: { id: arrived.id } },
      lines: {
        create: [
          {
            description: 'Cobre 50 %',
            quantity: 18,
            unit: 'kg',
            unitPrice: 11.6,
            totalCents: 20_880,
            inventoryItemId: copper.itemId,
            lotCode: 'CU-118',
            expiresAt: daysAgo(-420),
            movementId: arrived.id,
          },
          { position: 1, description: 'Portes', quantity: 1, unitPrice: 12, totalCents: 1200 },
        ],
      },
    },
  });
  await db.stockMovement.update({ where: { id: arrived.id }, data: { reason: 'Compra' } });
  await db.purchase.create({
    data: {
      organizationId,
      supplierId: suppliers.get('Agrocomercial La Vega')!,
      date: daysAgo(2),
      totalCents: 45_000,
      idempotencyKey: 'ejemplo-2',
      requestHash: '',
      createdById: manager,
      lines: {
        create: {
          description: 'Abono orgánico',
          quantity: 1000,
          unit: 'kg',
          unitPrice: 0.45,
          totalCents: 45_000,
          inventoryItemId: compost,
        },
      },
    },
  });
  const expenses: [string, string | null, number, number, string | null, string | null][] = [
    ['servicios', 'Vendimiadora', 96, 640, null, 'Viña Vieja'],
    ['servicios', 'Cosechadora de trigo', 150, 890, null, 'El Llano'],
    ['agua', null, 60, 212.4, null, 'Huerto de Casa'],
    ['maquinaria', 'Cambio de aceite y filtros del tractor', 45, 285.5, 'Taller Hermanos Ruiz', null],
    ['combustible', 'Gasolina de las motosierras', 20, 46.8, 'Combustibles del Alto', null],
    ['energia', 'Bombeo del pozo', 30, 134.25, null, null],
    ['seguros', 'Seguro agrario', 200, 1150, null, null],
  ];
  await db.expense.createMany({
    data: expenses.map(([category, concept, day, euros, supplier, plot]) => ({
      organizationId,
      category,
      concept,
      date: daysAgo(day),
      amountCents: Math.round(euros * 100),
      supplierId: supplier ? suppliers.get(supplier)! : null,
      plotId: plot ? at(plot).id : null,
      plantingId: plot ? at(plot).planting : null,
      createdById: manager,
    })),
  });

  const customers = new Map<string, string>();
  for (const [name, more] of [
    [
      'Restaurante La Era',
      { taxId: 'B00000001', email: 'pedidos@ejemplo.test', phone: '600 000 001', address: 'Calle Mayor, 1' },
    ],
    ['Mercado Central', { phone: '600 000 002', deliveryAddress: 'Puesto 14' }],
    ['Trufas del Norte', { taxId: 'B00000002', email: 'compras@ejemplo.test' }],
    ['Cooperativa San Isidro', {}],
  ] as const)
    customers.set(name, (await db.customer.create({ data: { organizationId, name, ...more } })).id);

  const truffle = await db.inventoryItem.create({
    data: {
      organizationId,
      name: 'Trufa negra',
      category: 'cosecha',
      cropId: crops.get('Encina micorrizada')!,
      unit: 'kg',
      trackLots: true,
      minQuantity: 1,
    },
  });
  type Sale = {
    customer: string;
    day: number;
    status: 'draft' | 'confirmed' | 'delivered';
    paidCents: number;
    dueIn?: number;
    line: { description: string; quantity: number; unitPrice: number; lotId?: string };
  };
  const sales: Sale[] = [];
  let balance = 0;
  let reserved = 0;
  const lotIds = new Map<string, string>();
  for (const lot of lots) {
    const harvest = await db.activity.create({
      data: {
        organizationId,
        plotId: at(lot.plot).id,
        plantingId: at(lot.plot).planting,
        kind: 'cosecha',
        performedAt: daysAgo(lot.day),
        durationMinutes: 240,
        hourCost: HOUR_COST,
        quantity: lot.qty,
        quantityUnit: 'kg',
        notes: `Lote ${lot.code}`,
      },
    });
    const sold = lot.sales.reduce((total, [, quantity]) => total + quantity, 0);
    const { id: lotId } = await db.lot.create({
      data: {
        organizationId,
        itemId: truffle.id,
        code: lot.code,
        quantity: (lot.qty - sold).toFixed(3),
        createdAt: daysAgo(lot.day),
      },
    });
    lotIds.set(lot.code, lotId);
    await db.stockMovement.create({
      data: {
        organizationId,
        itemId: truffle.id,
        lotId,
        kind: 'entrada',
        delta: lot.qty,
        reason: `Cosecha en ${lot.plot}`,
        performedAt: daysAgo(lot.day),
        sourceActivityId: harvest.id,
        createdAt: daysAgo(lot.day),
      },
    });
    balance += lot.qty - sold;
    for (const [customer, quantity, day] of lot.sales)
      sales.push({
        customer,
        day,
        status: 'delivered',
        paidCents: day > 7 ? Math.round(quantity * 62_000) : 0,
        dueIn: 30,
        line: { description: truffle.name, quantity, unitPrice: 620, lotId },
      });
  }
  // Uno que espera la entrega, con su producto reservado, y otro todavía en borrador.
  sales.push(
    {
      customer: 'Mercado Central',
      day: 1,
      status: 'confirmed',
      paidCents: 0,
      dueIn: 15,
      line: { description: truffle.name, quantity: 0.8, unitPrice: 640, lotId: lotIds.get('TR-2603')! },
    },
    {
      customer: 'Trufas del Norte',
      day: 0,
      status: 'draft',
      paidCents: 0,
      line: { description: truffle.name, quantity: 1, unitPrice: 600, lotId: lotIds.get('TR-2603')! },
    },
  );
  // Ventas anteriores, sin vínculo con almacén.
  for (let day = 30; day < 350; day += Math.round(between(9, 24))) {
    const m = monthOf(day);
    const winter = m === 12 || m <= 3;
    const totalCents = Math.round(
      winter
        ? between(60_000, 210_000)
        : m === 7 || m === 9
          ? between(90_000, 160_000)
          : between(8_000, 42_000),
    );
    const paid = day > 45 || random() > 0.5;
    sales.push({
      customer: pick([...customers.keys()]),
      day,
      status: 'delivered',
      paidCents: paid ? totalCents : Math.round(totalCents / 2),
      dueIn: 20,
      line: {
        description: winter ? 'Trufa negra' : 'Producto de temporada',
        quantity: 1,
        unitPrice: totalCents / 100,
      },
    });
  }
  sales.sort((a, b) => b.day - a.day);
  for (const [index, sale] of sales.entries()) {
    const { lotId, ...line } = sale.line;
    const date = daysAgo(sale.day);
    const number = index + 1;
    const totalCents = lineCents(line.quantity, line.unitPrice);
    const order = await db.salesOrder.create({
      data: {
        organizationId,
        number,
        customerId: customers.get(sale.customer)!,
        status: sale.status,
        date,
        dueAt: sale.dueIn ? daysAgo(sale.day - sale.dueIn) : null,
        deliveredAt: sale.status === 'delivered' ? date : null,
        totalCents,
        paidCents: sale.paidCents,
        createdById: people.get('sales')!,
        createdAt: date,
        lines: {
          create: {
            ...line,
            totalCents,
            ...(lotId && { inventoryItemId: truffle.id, lotId, unit: truffle.unit }),
          },
        },
        ...(sale.paidCents && {
          payments: {
            create: {
              organizationId,
              amountCents: sale.paidCents,
              method: 'transferencia',
              date,
              idempotencyKey: `ejemplo-${number}`,
              createdById: people.get('sales')!,
              createdAt: date,
            },
          },
        }),
      },
    });
    if (lotId && sale.status === 'delivered')
      await db.stockMovement.create({
        data: {
          organizationId,
          itemId: truffle.id,
          lotId,
          kind: 'salida',
          delta: -line.quantity,
          reason: `Pedido ${number}`,
          performedAt: date,
          orderId: order.id,
          createdAt: date,
        },
      });
    if (lotId && sale.status === 'confirmed') {
      reserved += line.quantity;
      await db.lot.update({ where: { id: lotId }, data: { reserved: line.quantity } });
    }
  }
  await db.orderCounter.create({ data: { organizationId, lastNumber: sales.length } });
  await db.inventoryItem.update({
    where: { id: truffle.id },
    data: { quantity: balance.toFixed(3), reserved: reserved.toFixed(3) },
  });
  console.log(
    `Datos de ejemplo: ${plots.length} parcelas, ${acts.length + lots.length + 1} labores, ${tasks.length} tareas`,
  );
}

await main().finally(() => db.$disconnect());
