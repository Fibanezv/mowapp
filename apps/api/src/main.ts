import { createApp } from './app.js';

const app = await createApp();
// Solo escucha en este equipo; en el servidor la publica el proxy.
await app.listen(Number(process.env['API_PORT'] ?? 3000), '127.0.0.1');
