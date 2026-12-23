# Arquitectura objetivo

**Estado:** diseño, todavía sin código. Lo que funciona hoy está en [ARQUITECTURA-IMPLEMENTADA.md](ARQUITECTURA-IMPLEMENTADA.md).

## Stack

| Capa | Elección | Motivo |
|---|---|---|
| Interfaz | **Angular 22** (componentes standalone, signals) | Requisito del proyecto |
| Estilos | **Tailwind CSS 4** y componentes propios sobre Angular CDK | Requisito; CDK aporta diálogos, menús y foco accesibles |
| Backend | **NestJS 12** en TypeScript | Módulos e inyección de dependencias como en Angular: se aprende una vez |
| Base de datos | **MySQL 8** | El servidor ya usa MySQL; evita cambiar de motor. Falta confirmar su versión exacta |
| Acceso a datos | **Prisma** con migraciones versionadas | Hoy no hay migraciones y cada cambio de tabla es un riesgo |
| Validación | **Zod** en un paquete compartido | La misma regla en formulario y API |
| Mapa | **MapLibre** y OpenFreeMap | Ya funciona. Turf.js sustituye a Shapely |
| Calendario | FullCalendar | Compatible con Angular 22 y ya usado en el proyecto anterior |
| Pruebas | **Vitest** y **Playwright** | Lógica y API; recorridos en navegador |
| Repositorio | Monorepo con workspaces de npm | Una sola instalación |

Versiones consultadas en npm el 23/12/2026. Condicionantes que se comprueban en la fase 0:

- **Node:** Angular CLI 22 pide `^24.15.0` y el equipo tiene 24.14.1. Hay que actualizar Node.
- **TypeScript:** Angular 22 admite `>=6.0 <6.1`, no la última 7.x. Se fija 6.0 en todo el monorepo.
- **Prisma 8 con MySQL:** validar bloqueos de fila (`FOR UPDATE`) y decimales. Si no encaja, la alternativa es Drizzle.

Python queda solo para scripts puntuales.

## Estructura

```text
mowApp/
├── apps/
│   ├── web/                Angular
│   │   └── src/app/
│   │       ├── core/       sesión, permisos, cliente API, errores
│   │       ├── ui/         tabla, formulario, diálogo, avisos, mapa
│   │       ├── layout/     menú, cabecera, navegación móvil
│   │       └── features/   una carpeta por módulo, con carga diferida
│   └── api/                NestJS
│       ├── prisma/         esquema, migraciones y datos de ejemplo
│       └── src/
│           ├── common/     sesión, roles, empresa activa, auditoría, paginación
│           └── modules/    una carpeta por módulo
├── packages/shared/        esquemas Zod, tipos, permisos y constantes
├── scripts/                utilidades (aquí sí cabe Python)
└── docs/
```

`app/`, `web/`, `tests/` y `requirements.txt` (Python) se mantienen hasta el cambio definitivo y se retiran en la fase 6.

## Convenciones de la API

Todos los recursos siguen el mismo patrón, bajo `/api/v1`:

| Acción | Ruta |
|---|---|
| Listar | `GET /plots?q=&page=&pageSize=&sort=&archived=` → `{ items, total, page, pageSize }` |
| Detalle | `GET /plots/:id` |
| Crear | `POST /plots` |
| Editar | `PATCH /plots/:id` |
| Archivar y recuperar | `POST /plots/:id/archive` · `POST /plots/:id/restore` |
| Borrar | `DELETE /plots/:id`; responde `409` si tiene historial |
| Transición | `POST /orders/:id/confirm`, `/deliver`, `/cancel` |

- Errores uniformes: `{ code, message, fields? }`.
- Edición simultánea: cada registro lleva `version`; si cambió entretanto, `409`.
- Operaciones de stock, pedidos y cobros: clave de idempotencia, como ahora.
- Importes en céntimos enteros. Cantidades en decimal, enviadas como texto para no perder precisión.
- La empresa sale siempre de la sesión, nunca del cuerpo de la petición.

## Modelo de datos

Se conservan las tablas actuales y se añade:

- **Comunes:** `updated_at`, `updated_by`, `archived_at`, `version`. Fechas reales en lugar de texto.
- **Campo:** `farms`, `crops`, `crop_varieties`, `harvests`, `activity_inputs`, `activity_workers`, `incidents`, `machines`.
- **Almacén:** `lots`, `stock_reservations`, `stock_counts`, `suppliers`, `purchases`, `purchase_lines`, `expenses`.
- **Ventas:** `deliveries`, `delivery_lines`, `customer_addresses`.
- **Base:** `attachments`, `notifications`.

## Qué se conserva del proyecto actual

- **Reglas ya resueltas:** descuento de stock atómico, reintentos sin duplicar, trazabilidad cosecha → lote → pedido, precisión decimal y validación de polígonos.
- **Pruebas:** las 8 actuales describen ese comportamiento y se traducen antes de escribir cada módulo.
- **Seguridad:** sesión en servidor con cookie HttpOnly, CSRF, Argon2 y límite de intentos. Los hashes Argon2 son portables, así que las contraseñas deberían seguir valiendo; se comprueba en la fase 1.
- **Identidad visual:** la paleta verde, la tipografía y la disposición pasan a ser el tema de Tailwind.

## Despliegue

Angular se compila a archivos estáticos que sirve NGINX, y la API corre como un único proceso Node. La compilación se hace **fuera del servidor**, que tiene poca memoria, y se sube el resultado. La versión nueva se prueba en un subdominio aparte antes de sustituir a la actual.
