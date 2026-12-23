# Revisión final de Mowapp: backend y frontend

> Revisión estática del 23/10/2026 y adiciones del 24/10 y 26/10/2026. El código vive ahora en `E:\mowApp` (las rutas `work/mowapp-platform/` de este texto ya no existen). El estado vigente de cada hallazgo está en ../ESTADO.md.

**Fecha:** 23 de octubre de 2026. **Alcance:** `work/mowapp-platform/app/main.py`, `models.py`, `db.py`, `web/assets/app.js` y `tests/test_core.py`. Revisión estática independiente de la implementación; no modifiqué el producto ni ejecuté sus pruebas. Las conclusiones se refieren al código leído, no a una instalación de producción.

## Estado de los seis hallazgos anteriores

| Hallazgo | Estado actual | Evidencia en código |
|---|---|---|
| Stripe: entrega de eventos fuera de orden | **Resuelto en código; integración externa pendiente de probar.** | `main.py:695-729` ya no degrada la suscripción a `pending` al recibir Checkout y consulta el estado actual de la suscripción en Stripe. `tests/test_core.py:128-163` comprueba dos órdenes usando un proveedor simulado. Falta probar firmas, eventos y reintentos reales en Stripe test. |
| Cobros concurrentes, reintentos y trazabilidad | **Resuelto en diseño y código; concurrencia real pendiente de probar.** | `main.py:595-644` exige clave única, actualiza el saldo con condición atómica y registra `PaymentRecord` por cobro; `models.py:180-189` impone unicidad. La prueba existente verifica un reintento secuencial, pero no solicitudes concurrentes en PostgreSQL. |
| Contraseña temporal sin obligación de cambiarla | **Resuelto en código y prueba local.** | `main.py:200-201` bloquea el resto de rutas; `main.py:832-847` invalida las sesiones tras el cambio; `tests/test_core.py:88-105` prueba el recorrido. El frontend dirige al formulario de cambio. |
| Inicio de sesión sin límite de intentos | **Mitigado; revisar despliegue.** | `main.py:267-300` mantiene contadores por correo e IP y bloqueo temporal; `tests/test_core.py:119-125` prueba cinco fallos. Debe configurarse correctamente la IP cliente detrás del proxy y controlar el abuso de bloqueos deliberados por correo. |
| Checkout reutiliza una sesión cancelada | **Resuelto en código.** | `main.py:671` usa una clave nueva por intento y rechaza Checkout si ya hay suscripción activa. No hay prueba automatizada de dos intentos reales en Stripe test. |
| Probabilidad de lluvia de la primera hora | **Resuelto en código.** | `main.py:754-764` busca la hora que coincide con `current.time`. Falta prueba con respuesta meteorológica simulada. |

## Pendientes relevantes para publicación

### Alto: validar concurrencia de cobros y aislamiento en PostgreSQL

La aplicación exige PostgreSQL cuando `COMMERCIAL_MODE=true` (`main.py:34-40`), pero las pruebas actuales fijan SQLite (`tests/test_core.py:7-10`). La actualización condicional de cobros es una corrección adecuada en PostgreSQL, aunque todavía no hay evidencia de dos peticiones simultáneas que intentan cobrar más que el saldo, ni una prueba completa de aislamiento A/B con ese motor. Ejecutar ambas en una base de pruebas PostgreSQL antes de aceptar dinero o datos de clientes. La revisión de rutas muestra filtros por `organization_id` y comprobaciones `belongs` en los accesos existentes; no se ha demostrado una fuga cruzada en este pase.

### Resuelto: el mapa comprueba la integridad del código cargado

`web/assets/app.js:215` fija Leaflet 1.9.4 y aplica hashes Subresource Integrity tanto al CSS como al JavaScript, con `crossOrigin='anonymous'`. Una respuesta alterada del CDN queda rechazada por el navegador. El coordinador informó que verificó la carga del mapa en navegador; esta revisión comprobó los atributos en código, pero no repitió esa prueba. La dependencia del CDN sigue siendo un riesgo de disponibilidad, no el riesgo de ejecución de código sin integridad descrito antes.

### Medio: el bloqueo por correo puede usarse para impedir accesos legítimos

`main.py:271-289` bloquea una cuenta durante 15 minutos después de cinco contraseñas erróneas, sin ventana de reinicio del contador al expirar el bloqueo. Tras 15 minutos, un solo intento incorrecto vuelve a bloquearla. Cualquiera que conozca el correo puede mantener la cuenta inaccesible con un intento cada 15 minutos. Limitar principalmente por origen y ritmo, reiniciar contadores tras una ventana, y añadir alertas o recuperación que no dependa de que el atacante deje de intentarlo. Probar la secuencia cinco fallos → esperar fin del bloqueo → un fallo y un acceso correcto.

### Medio: gestión de la suscripción aún incompleta

El frontend permite contratar mediante Checkout (`app.js:139`) y el backend registra eventos, pero no hay ruta ni control visible para abrir el portal de gestión de Stripe, cambiar plan o cancelar desde Mowapp. El archivo de entorno anuncia `STRIPE_PRICE_PRO` mientras Checkout siempre usa Starter (`main.py:664-669`). Antes de vender varios planes, definir sus prestaciones y habilitar gestión/cancelación o un proceso de soporte documentado. Esto es una carencia funcional comercial, no una fuga de seguridad observada.

### Condición operativa, no defecto demostrado

La publicación requiere proveedor de teselas y meteorología con licencia comercial, claves reales, HTTPS, copias restaurables, migraciones y supervisión. `COMMERCIAL_MODE` comprueba que ciertas variables existen, pero no prueba que servicios, permisos, precios o restauración funcionen. Los webhooks se verifican por firma en código; sus pruebas actuales sustituyen la verificación por un simulador, por lo que hace falta una prueba de integración con Stripe test. [Stripe indica que los webhooks pueden llegar fuera de orden y repetirse](https://docs.stripe.com/webhooks#event-delivery-behaviors).

**Veredicto:** las seis correcciones principales y la integridad de Leaflet están presentes en código. El producto sigue **no verificado para publicación comercial** por las pruebas pendientes de PostgreSQL/Stripe y la configuración operativa real. La revisión no certifica ausencia de vulnerabilidades.

## Revisión adicional: seguimiento por cultivo y lotes (24 de octubre de 2026)

Alcance: nueva `Activity.planting_id/quantity_unit`, artículos con `track_lots`, movimientos con `lot_code/source_activity_id`, migración SQLite local, formularios y prueba `test_crop_activity_and_lot_traceability_stay_within_company`. Revisión estática independiente; no se modificó código ni se ejecutaron pruebas.

### Resuelto en código y prueba local — precisión de cantidades

`main.py:106-114,188-191,207-225` comprueba ahora que cantidades de actividad admitan dos decimales y movimientos/mínimos de almacén tres, acordes con `Numeric(14,2/3)` del esquema. `tests/test_core.py:135-136,148-149` rechaza los ejemplos `0.005 kg` y `0.0004 kg` con 422. El coordinador informó que la suite local pasó; esta revisión comprobó código y aserciones, sin repetir la ejecución. Queda contrastar el comportamiento con PostgreSQL.

### Resuelto en código y prueba local — correspondencia de cosecha y artículo

`InventoryItem.crop_name` vincula el artículo a un cultivo (`models.py:135`). `main.py:669-678` compara ese valor con el cultivo de la plantación de la cosecha, además de unidad, tipo y empresa. `tests/test_core.py:150-153` prueba que una cosecha de tomate no puede entrar en un artículo de patata. La interfaz ofrece la asociación al crear artículos con lotes y filtra las cosechas elegibles. El vínculo es por nombre de cultivo normalizado, por lo que cambios futuros de nombre necesitarán una migración o identificador estable.

### Medio, pendiente — las cosechas históricas no adquieren unidad al migrar SQLite

`main.py:49-78` añade las columnas nuevas a una base SQLite local existente y conserva filas. Ahora también rellena `inventory_items.crop_name` desde movimientos ya vinculados a cosechas con plantación. Las actividades anteriores con `quantity` siguen con `quantity_unit=NULL`; `main.py:673-674` impide usarlas como origen de una entrada por lote. Un usuario con cosechas históricas cuantificadas no puede enlazarlas sin corrección de datos o registro nuevo. El backfill de `crop_name` elige un origen sin orden explícito: si un artículo antiguo mezcló cosechas de cultivos diferentes, requiere revisión manual antes de presentar el resultado como trazable.

### Riesgo de despliegue — PostgreSQL existente no recibe estas columnas

La migración en `main.py:49-69` sólo opera sobre SQLite. `Base.metadata.create_all(engine)` de la línea 46 no añade columnas a tablas existentes de PostgreSQL. Si esta versión se instala sobre una base PostgreSQL anterior, consultas como `/api/activities` o `/api/inventory` fallarán al pedir columnas inexistentes. La documentación actual indica que aún no existe despliegue público; por eso es una condición de actualización, no una rotura observada en producción. Preparar una migración versionada antes de la primera actualización comercial.

### Corregido en código; prueba concurrente pendiente — carrera entre artículos para una cosecha

La primera lectura encontró que dos entradas simultáneas de la misma cosecha hacia artículos distintos podían superar `Activity.quantity`: se bloqueaba el artículo, pero no la actividad origen. El coordinador añadió `SELECT ... FOR UPDATE` sobre la actividad en `main.py:669-672` antes de sumar sus movimientos. El orden de bloqueo es estable a nivel de la ruta revisada; falta una prueba concurrente con PostgreSQL para confirmar el resultado. La prueba existente sólo cubre operaciones secuenciales.

Las rutas nuevas comprueban `organization_id` en parcelas, plantaciones, actividades, artículos y lotes; esta revisión no encontró un acceso entre empresas reproducible en ellas.

## Revisión adicional: lote → línea de pedido (24 de octubre de 2026)

El pedido nuevo puede vincular una línea a un artículo y lote. La API comprueba que artículo y cliente pertenecen a la empresa, suma la demanda de varias líneas del mismo lote antes de descontar y guarda pedido, líneas, movimientos negativos y auditoría en una transacción. Las líneas sin vínculo no alteran almacén. La suite local verifica aislamiento, saldo insuficiente, reintento de clave, rol comercial y vínculo de movimiento a pedido; la interfaz se probó con un pedido sintético que redujo el lote de 50 a 45 kg.

La revisión estática detectó y el coordinador corrigió dos carreras: una colisión de clave de operación podía ocurrir en `flush()` antes de `commit()` y ahora ambos están bajo el mismo manejo de `IntegrityError`; además, un `InventoryItem` leído antes de `FOR UPDATE` podía conservar en el identity map un saldo anterior, por lo que las rutas de movimiento y pedido usan `populate_existing=True` al bloquear. **No se ha ejecutado una prueba concurrente real en PostgreSQL** que demuestre estos casos.

La actualización de esquemas previos sólo existe para SQLite local. Un PostgreSQL anterior necesita una migración versionada para columnas e índices de actividades, lotes, pedidos y movimientos; `create_all` no los añade. Los pedidos antiguos quedan sin vínculo ni descuento retroactivo. El movimiento por línea es único en esta entrega: una anulación o devolución futura requerirá referencias y límites de compensación separados, sin borrar la salida original. Tampoco están resueltos reembolsos de cobros anotados.

## Actualización del mapa del piloto (26 de octubre de 2026)

El proveedor OSM bloqueó las teselas en el VPS. El piloto usa ahora OpenFreeMap con MapLibre GL JS 5.12.0, incluido en `web/assets/vendor` junto a su licencia. La ruta anterior con Leaflet se conserva sólo si se configura `MAP_TILE_URL`. En la prueba local se vio el mapa, se dibujó y guardó un polígono válido y se abrió en su ficha; la suite completa pasó. Falta instalar y verificar este paquete en el servidor. OpenFreeMap es una dependencia externa sin SLA.
