import type { CropFamily, LandDesign } from '@mowapp/shared';
import { type Ground, mottle, trees } from './ground';
import { chance, patches } from './layer';

type Cover = Exclude<LandDesign, CropFamily>;

/** Suelo de los terrenos que se eligen a mano. Los que faltan tienen el suyo en `art.css`. */
export const FLOORS: Partial<Record<LandDesign, string>> = {
  flores: 'pradera-ground',
  dehesa: 'monte-pale',
  rastrojo: 'cereal-pale',
  terrazas: 'vina-ground',
  citricos: 'frutales-ground',
  colmenas: 'pradera-ground',
  lineas: 'flat-ochre',
  ondas: 'flat-green',
  cuadros: 'flat-sand',
  lunares: 'flat-earth',
  hojas: 'flat-leaf',
  relieve: 'flat-sand',
};

/** Terrenos que no salen del nombre del cultivo: solo aparecen si alguien los elige. */
export const COVERS: Record<Cover, (g: Ground) => void> = {
  flores(g) {
    const { pen, s } = g;
    mottle(g, ['pradera-dark', 'pradera-pale']);
    pen.layer('tuft', { stroke: 'pradera-dark', w: 0.2 * s });
    const petals = ['flores-red', 'flores-pale', 'flores-yellow', 'lavanda-light'];
    petals.forEach((tone, i) => pen.layer(`petal${i}`, { stroke: tone, w: (i === 1 ? 0.3 : 0.26) * s }));
    pen.layer('eye', { stroke: 'girasol-head', w: 0.1 * s });
    g.plants(0.5 * s, 0.5 * s, 0.4 * s, (x, y, a, b) => {
      const luck = chance(a, b);
      const px = x + (chance(b, a) - 0.5) * 0.5 * s;
      const py = y + (chance(a, b + 3) - 0.5) * 0.5 * s;
      const thick = patches(x / (2.4 * s), y / (2.4 * s));
      if (luck < 0.12) pen.dot('tuft', px, py);
      if (luck + thick * 0.5 < 0.95) return;
      // Cada flor crece en corros.
      const kind =
        Math.floor((patches(x / (3.4 * s) + 20, y / (3.4 * s)) * 1.6 + chance(b, a + 9) * 0.5) * 2) % 4;
      pen.dot(`petal${kind}`, px, py);
      if (kind === 1) pen.dot('eye', px, py);
    });
  },
  dehesa(g) {
    const { pen, s } = g;
    mottle(g, ['monte-ground', 'pradera-pale'], 0.45);
    pen.layer('tuft', { stroke: 'monte-dark', w: 0.18 * s });
    g.plants(0.8 * s, 0.9 * s, 0.4 * s, (x, y, a, b) => {
      if (chance(a, b) > 0.76) pen.dot('tuft', x + (chance(b, a) - 0.5) * s, y);
    });
    const tree = trees(pen, 'encinar', 0.82 * s, [1, 0.7]);
    g.plants(
      2.5 * s,
      2.7 * s,
      1.1 * s,
      (x, y, a, b) => {
        const luck = chance(a + 3, b);
        if (luck > 0.2)
          tree(x + (chance(b, a) - 0.5) * 1.5 * s, y + (luck - 0.5) * 1.1 * s, luck > 0.55 ? 0 : 1, luck);
      },
      0.5,
    );
  },
  rastrojo(g) {
    const { pen, s } = g;
    mottle(g, ['cereal-ground', 'cereal-dark']);
    pen.layer('stubble', { stroke: 'cereal-dark', w: 0.09 * s, o: 0.8 });
    g.rows(0.36 * s, 0.4 * s, (p) => pen.line('stubble', p));
    pen.layer('shade', { stroke: 'shade', w: 0.86 * s, o: 0.26 });
    pen.layer('bale', { stroke: 'cereal-track', w: 0.86 * s });
    pen.layer('straw', { stroke: 'cereal-pale', w: 0.62 * s });
    pen.layer('turn', { stroke: 'cereal-track', w: 0.3 * s });
    pen.layer('core', { stroke: 'cereal-pale', w: 0.15 * s });
    g.plants(
      2.6 * s,
      2.9 * s,
      1 * s,
      (x, y, a, b) => {
        const px = x + (chance(a, b) - 0.5) * 0.9 * s;
        const py = y + (chance(b, a) - 0.5) * 0.7 * s;
        pen.dot('shade', px + 0.18 * s, py + 0.24 * s);
        for (const part of ['bale', 'straw', 'turn', 'core']) pen.dot(part, px, py);
      },
      0.5,
    );
  },
  arrozal(g) {
    const { pen, s } = g;
    pen.layer('sky', { stroke: 'arrozal-pale', w: 0.12 * s, o: 0.7 });
    pen.layer('bank', { stroke: 'verge', w: 0.42 * s });
    pen.layer('grass', { stroke: 'verge-dark', w: 0.12 * s });
    pen.layer('rice', { stroke: 'arrozal-leaf', w: 0.2 * s });
    g.plants(1.3 * s, 2.2 * s, 0.7 * s, (x, y, a, b) => {
      if (chance(a, b) > 0.45)
        pen.line('sky', [
          [x - 0.5 * s, y],
          [x + (0.2 + chance(b, a) * 0.6) * s, y],
        ]);
    });
    g.plants(0.42 * s, 0.38 * s, 0.6 * s, (x, y, a, b) => {
      if (a % 8 && chance(a, b) > 0.16) pen.dot('rice', x, y);
    });
    g.rows(0.42 * s, 0.1 * s, (p, i) => {
      if (i % 8) return;
      pen.line('bank', p);
      pen.line('grass', p);
    });
  },
  terrazas(g) {
    const { pen, s } = g;
    mottle(g, ['vina-dark', 'vina-pale']);
    pen.layer('drop', { stroke: 'shade', w: 0.4 * s, o: 0.24 });
    pen.layer('wall', { stroke: 'terrazas-wall', w: 0.36 * s });
    pen.layer('stone', { stroke: 'terrazas-stone', w: 0.2 * s });
    g.rows(1.9 * s, 0.35 * s, (p) => {
      pen.line(
        'drop',
        p.map(([x, y]) => [x + 0.06 * s, y + 0.24 * s]),
      );
      pen.line('wall', p);
    });
    g.plants(1.9 * s, 0.34 * s, 0.4 * s, (x, y, a, b) => {
      if (chance(a, b) > 0.2) pen.dot('stone', x, y + (chance(b, a) - 0.5) * 0.1 * s);
    });
    const tree = trees(pen, 'olivar', 0.46 * s);
    g.plants(1.9 * s, 1.35 * s, 1.2 * s, (x, y, a, b) => {
      const luck = chance(a, b + 5);
      if (luck > 0.08) tree(x + (luck - 0.5) * 0.3 * s, y - 0.92 * s, luck < 0.3 ? 1 : 0, luck);
    });
  },
  citricos(g) {
    const { pen, s } = g;
    mottle(g, ['frutales-grass-dark', 'frutales-grass-pale']);
    pen.layer('soil', { stroke: 'frutales-soil', w: 1.45 * s, o: 0.8 });
    const spots: [number, number, number][] = [];
    g.plants(1.8 * s, 1.7 * s, 1 * s, (x, y, a, b) => {
      const luck = chance(a, b + 2);
      if (luck < 0.03) return;
      pen.dot('soil', x, y);
      spots.push([x + (luck - 0.5) * 0.14 * s, y, luck]);
    });
    const tree = trees(pen, 'frutales', 0.62 * s);
    for (const [x, y, luck] of spots) tree(x, y, luck < 0.25 ? 1 : 0, luck);
    pen.layer('fruit', { stroke: 'citricos-fruit', w: 0.21 * s });
    spots.forEach(([x, y, luck], i) => {
      for (let k = 0; k < 5; k++) {
        const turn = luck * 6 + k * 1.26;
        const reach = (0.22 + chance(i, k) * 0.32) * s;
        pen.dot('fruit', x + Math.cos(turn) * reach, y + Math.sin(turn) * reach);
      }
    });
  },
  colmenas(g) {
    const { pen, s } = g;
    COVERS.flores(g);
    pen.layer('shade', { fill: 'shade', o: 0.28 });
    pen.layer('hive', { fill: 'terrazas-stone' });
    pen.layer('hive2', { fill: 'invernadero-roof' });
    pen.layer('lid', { stroke: 'terrazas-wall', w: 0.07 * s });
    pen.layer('door', { stroke: 'black', w: 0.12 * s });
    g.plants(1.9 * s, 1.5 * s, 1 * s, (x, y, a, b) => {
      if (a % 2) return;
      const half = 0.42 * s;
      const box = (dx = 0): [number, number][] => [
        [x - half + dx, y - half + dx],
        [x + half + dx, y - half + dx],
        [x + half + dx, y + half + dx],
        [x - half + dx, y + half + dx],
      ];
      pen.area('shade', box(0.16 * s));
      pen.area(chance(a, b) > 0.5 ? 'hive' : 'hive2', box());
      pen.line('lid', [
        [x - half, y - half * 0.2],
        [x + half, y - half * 0.2],
      ]);
      pen.dot('door', x, y + half * 0.72);
    });
  },

  // Estilo sencillo: dos o tres tintas planas, sin plantas ni sombras.
  lineas(g) {
    g.pen.layer('wide', { stroke: 'flat-sand', w: 0.5 * g.s });
    g.pen.layer('thin', { stroke: 'flat-earth', w: 0.12 * g.s });
    g.rows(0.75 * g.s, 0.7 * g.s, (p, i) => g.pen.line(i % 2 ? 'thin' : 'wide', p));
  },
  ondas(g) {
    const { pen, s } = g;
    pen.layer('dark', { stroke: 'flat-leaf', w: 0.3 * s });
    pen.layer('light', { stroke: 'flat-pale', w: 0.12 * s });
    g.rows(0.6 * s, 1 * s, (p, i) =>
      pen.line(
        i % 2 ? 'dark' : 'light',
        p.map(([x, y]) => [x, y + Math.sin(x / (1.1 * s)) * 0.36 * s]),
      ),
    );
  },
  cuadros(g) {
    const { pen, s } = g;
    ['flat-green', 'flat-ochre', 'flat-leaf', 'flat-earth'].forEach((tone, i) =>
      pen.layer(`c${i}`, { fill: tone }),
    );
    const half = 0.68 * s;
    g.plants(1.6 * s, 1.6 * s, 1.15 * s, (x, y, a, b) =>
      pen.area(`c${(a * 3 + b + 8 + Math.floor(chance(a, b) * 2)) % 4}`, [
        [x - half, y - half],
        [x + half, y - half],
        [x + half, y + half],
        [x - half, y + half],
      ]),
    );
  },
  lunares(g) {
    const { pen, s } = g;
    pen.layer('big', { stroke: 'flat-pale', w: 0.72 * s });
    pen.layer('mid', { stroke: 'flat-green', w: 0.4 * s });
    pen.layer('small', { stroke: 'flat-pale', w: 0.2 * s });
    g.plants(
      0.85 * s,
      1.7 * s,
      0.8 * s,
      (x, y, a) => {
        if (a % 2) return pen.dot('small', x, y);
        pen.dot('big', x, y);
        pen.dot('mid', x, y);
      },
      0.5,
    );
  },
  hojas(g) {
    const { pen, s } = g;
    pen.layer('leaf', { fill: 'flat-green' });
    pen.layer('other', { fill: 'flat-pale' });
    pen.layer('vein', { stroke: 'flat-leaf', w: 0.07 * s });
    g.plants(1.15 * s, 1.15 * s, 0.95 * s, (x, y, a, b) => {
      const side = (a + b) % 2 ? 1 : -1;
      const at = (along: number, wide: number): [number, number] => [
        x + (along * side - wide) * 0.42 * s,
        y + (along + wide * side) * 0.42 * s,
      ];
      const outline = [0, 0.62, 0.92, 0.62, 0];
      const half = outline.map((w, i) => at((i / 2 - 1) * 1.2, w * 0.5));
      const back = outline.map((w, i) => at((i / 2 - 1) * 1.2, -w * 0.5)).reverse();
      pen.area(chance(a, b) > 0.72 ? 'other' : 'leaf', [...half, ...back]);
      pen.line('vein', [at(-1.2, 0), at(0.9, 0)]);
    });
  },
  relieve(g) {
    const { pen, s } = g;
    pen.layer('line', { stroke: 'flat-ochre', w: 0.12 * s });
    pen.layer('main', { stroke: 'flat-earth', w: 0.2 * s });
    g.rows(0.55 * s, 1.1 * s, (p, i) =>
      pen.line(
        i % 4 ? 'line' : 'main',
        p.map(([x, y]) => [x, y + (patches(x / (4.5 * s) + 3, y / (4.5 * s)) - 0.5) * 2.1 * s]),
      ),
    );
  },
};
