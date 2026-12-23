# Mowapp

Aplicación web para gestionar una explotación agrícola: qué hay en el campo, qué se ha hecho, qué queda por hacer, qué hay en el almacén y qué se ha vendido. Permite seguir cada producto desde la parcela hasta el cliente.

Está pensada para explotaciones pequeñas y medianas, con cualquier cultivo, y se usa desde el ordenador o el móvil.

## Qué incluye

- **Dashboard:** cada finca con su plano, el tiempo y sus totales de tareas, trabajo, riego, cosecha y ventas, y un calendario de tareas.
- **Campo:** fincas, parcelas dibujadas sobre el mapa, cultivos y campañas, con gráficos de cada finca y parcela por campaña o entre dos fechas.
- **Trabajo:** agenda de tareas y registro de labores, riegos, tratamientos e incidencias, con las horas y el agua de cada parcela.
- **Cosechas:** lo recogido por mes, cultivo y parcela, con su rendimiento, y el histórico completo.
- **Almacén:** existencias, materiales y herramientas, movimientos, avisos de mínimo y lotes con su origen.
- **Compras y costes:** proveedores, compras que entran en el almacén, gastos y lo que cuesta cada parcela y cada cultivo.
- **Ventas:** clientes, pedidos con reserva de existencias, entregas, devoluciones y cobros.
- **Informes:** producción, horas, agua, costes y margen por cultivo.
- **Equipo:** usuarios con permisos según su función: propietario, gestión, campo, ventas o consulta.

## Tecnología

| Parte | Herramientas |
|---|---|
| Interfaz | Angular, Tailwind CSS |
| API | NestJS, TypeScript |
| Base de datos | MySQL, Prisma |
| Pruebas | Vitest, Playwright |

## Arrancar en local

Necesitas Node con npm y Docker Desktop abierto.

```powershell
npm install
npm run setup
npm run dev
```

La aplicación se abre en `http://localhost:4200` y la documentación de la API en `http://localhost:3000/api/docs`.

`npm run setup` prepara la base de datos local y **sustituye su contenido** por una finca de ejemplo. Para entrar en ella: `propietaria@ejemplo.test`, contraseña `finca-de-ejemplo`. Hay otra cuenta por cada función: `gestion@`, `campo@`, `ventas@` y `consulta@ejemplo.test`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Arranca la aplicación y la API |
| `npm run build` | Compila el proyecto |
| `npm test` | Pruebas de la lógica y la API |
| `npm run e2e` | Pruebas en el navegador |
| `npm run org:create` | Crea una empresa y su propietario |
| `npm run lint` | Revisa el código y el formato |

## Carpetas

```text
apps/web/          Interfaz
apps/api/          API y base de datos
packages/shared/   Tipos y validaciones comunes
```
