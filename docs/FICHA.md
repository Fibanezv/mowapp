# Ficha del proyecto

## Objetivo base

Mowapp es la herramienta con la que una explotación agrícola pequeña o mediana lleva en un solo sitio **qué tiene en el campo, qué se ha hecho, qué hay que hacer, qué queda en el almacén y qué se ha vendido**, y puede seguir cada producto desde la parcela hasta el cliente.

La frase que decide si algo entra o no: *¿ayuda a planificar, registrar o entender el ciclo parcela → cultivo → labor → cosecha → almacén → venta?*

## Ficha

| | |
|---|---|
| **Nombre** | Mowapp |
| **Tipo** | Aplicación web de gestión agrícola, multiempresa, adaptable a móvil |
| **Idioma y moneda** | Español, euro |
| **Origen** | Gestión de cultivos de trufa; después se amplió a cualquier cultivo |
| **Uso actual** | Piloto familiar privado |
| **Meta** | SaaS funcional: aplicación y gestión interna completas |
| **Fuera de alcance por ahora** | Registro público, landing, planes, cobro de suscripciones |
| **Tecnología actual** | Python (FastAPI) y JavaScript sin framework. Se sustituye |
| **Tecnología objetivo** | Angular + Tailwind y backend en TypeScript ([ARQUITECTURA-OBJETIVO.md](ARQUITECTURA-OBJETIVO.md)) |

## Quién la usa

| Rol | Necesita | Dónde |
|---|---|---|
| Propietario (`owner`) | Ver la situación, costes y ventas; gestionar equipo y ajustes | Ordenador y móvil |
| Gestión (`manager`) | Planificar campañas, tareas, almacén y pedidos | Ordenador |
| Campo (`worker`) | Ver sus tareas y registrar labores en pocos toques | Móvil |
| Ventas (`sales`) | Clientes, pedidos, entregas y cobros | Ordenador y móvil |
| Consulta (`viewer`) | Mirar sin modificar | Cualquiera |

## Principios

1. **Todo lo que se crea se puede consultar, editar y retirar.** Sin excepciones silenciosas.
2. **No se pierde historial.** Lo que tiene datos asociados se archiva. Stock y cobros se corrigen con un movimiento contrario, nunca borrando.
3. **Los módulos se hablan.** Aplicar un insumo descuenta almacén; cosechar puede crear un lote; entregar un pedido lo consume.
4. **Una empresa nunca ve datos de otra.** Se comprueba en el servidor y con pruebas automáticas.
5. **Móvil primero en el campo.** Registrar una labor habitual debe caber en una pantalla.

## Qué significa "al 100 %"

La aplicación estará completa cuando cada módulo de [ANALISIS-FUNCIONAL.md](ANALISIS-FUNCIONAL.md) cumpla todo esto:

- Alta, listado, detalle, edición y archivado o borrado desde la interfaz.
- Listados con búsqueda, filtros, orden y paginación.
- Estados de carga, vacío, error y sin permiso.
- Permisos por rol y aislamiento entre empresas con pruebas automáticas.
- Funciona en móvil y con teclado.
- Los cambios quedan en la auditoría.

## Supuestos por confirmar

- Hay cultivos permanentes (truferas, olivos, almendros) además de los de temporada. Por eso una plantación puede durar varias campañas.
- Una empresa puede tener varias fincas.
- La factura fiscal queda fuera: se generan albaranes y resúmenes, no facturas legales.
- El registro de tratamientos se diseña para poder servir de cuaderno de campo, pero los requisitos legales hay que contrastarlos antes de anunciarlo como tal.
