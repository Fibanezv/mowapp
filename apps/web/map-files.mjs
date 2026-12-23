// Los archivos que el mapa carga aparte, solo al abrirlo. Se copian de la librería y no van a git.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = dirname(fileURLToPath(import.meta.resolve('maplibre-gl')));
const to = join(import.meta.dirname, 'public', 'mapa');
mkdirSync(to, { recursive: true });
cpSync(join(from, 'maplibre-gl-worker.mjs'), join(to, 'worker.js'));
cpSync(join(from, 'maplibre-gl.css'), join(to, 'map.css'));
