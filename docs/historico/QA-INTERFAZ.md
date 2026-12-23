# Mowapp · pase QA de interfaz y contrato

> Registro histórico de pases (23/10 a 26/10/2026). La suite tiene 8 pruebas, no 7 como dice el tercer pase. Tras la reestructuración del 23/12/2026 no se ha repetido ninguna prueba; el estado vigente está en ../ESTADO.md.

## Actualización del mapa · 26/10/2026

Con un servidor local y una base SQLite temporal se creó una cuenta sintética. En «Nueva parcela», MapLibre cargó el estilo y las teselas de OpenFreeMap con atribución visible; tres clics generaron los vértices JSON y el polígono apareció sobre el mapa. Un polígono de superficie excesiva fue rechazado por la API; después se guardó uno pequeño de 0,47 ha y se volvió a ver en la ficha con tres vértices registrados. Los archivos MapLibre del paquete respondieron HTTP 200. `node --check` y las 8 pruebas locales pasaron. Esta prueba **no** cubre la nueva versión en el VPS ni el paso móvil. El entorno sintético y la base temporal se eliminaron al terminar.

## Actualización del piloto familiar · 24/10/2026

En servidor local `127.0.0.1:8766` y base SQLite temporal se creó una cuenta sintética y dos parcelas con polígonos en ubicaciones distintas. La interfaz cargó las teselas OSM en el editor, mostró la delimitación en la ficha y calculó la superficie. El dashboard consultó Open-Meteo y mostró datos reales de ambas parcelas al usar el carrusel, con atribución y enlace a CC BY 4.0. Se verificó que Administración ya no muestra suscripciones. El recorrido se hizo en navegador de escritorio; falta repetirlo en móvil sobre este cambio y ensayar el despliegue real. Los pases descritos debajo son históricos y las observaciones sobre suscripciones comerciales ya no son bloqueantes del piloto.

Primer pase: 23-10-2026, `web/assets/app.js` de 55 251 bytes, servidor local `127.0.0.1:8765` y SQLite de prueba `data/uiqa3.db`. Segundo pase: 24-10-2026, `web/assets/app.js` de 62 284 bytes (24-10-2026 00:51) y backend cargado en el servidor de prueba `127.0.0.1:8766` con SQLite nueva `data/uiqa4.db`. El backend siguió recibiendo cambios después de iniciar ese servidor; las conclusiones del segundo pase se limitan a las rutas ejecutadas y al código indicado. Ambos pases usaron Chromium/Chrome sin interfaz a 390 × 844, cuenta y datos sintéticos. Alcance: criterios propuestos en `work/mowapp-producto.md`. No se usaron servicios de pago ni meteorología reales.

## Resultado ejecutado

`node --check web/assets/app.js` pasó. El recorrido de navegador `work/mowapp-uiqa.cjs` pasó tras adaptar los selectores de prueba al menú móvil y al formulario de pedido actualizado. No hubo errores JavaScript de página durante ese recorrido. La primera ejecución con correo `.invalid` obtuvo 422 por validación de entrada; se corrigió el dato sintético del test a `example.com`. Las primeras fallas de clic se debían a que el test intentó pulsar el menú lateral cerrado o eligió botones duplicados del estado vacío; no se atribuyen a la aplicación.

**Segundo pase ejecutado:** en navegador móvil se registró una cosecha de 10 kg ligada a un `planting_id`; se creó un artículo controlado por lotes, se ingresaron 6 kg en `QA-LOTE` con esa cosecha como origen, se retiraron 2 kg y `/api/inventory/lots` devolvió saldo 4 kg. `/api/inventory/{id}/movements` devolvió dos movimientos y la entrada conservó `source_activity_id` de la cosecha. El menú móvil tuvo `inert=true` cerrado, `false` abierto y `true` al volver a cerrar. No aparecieron errores JavaScript en la página. El primer intento de este pase se interrumpió por un selector de prueba ambiguo («Parcela» coincidía también con «Cultivo de la parcela»); con selector exacto pasó. Se ejecutó mediante navegador y peticiones autenticadas del mismo contexto, sin modificar código de aplicación.

| Criterio | Comprobación | Estado | Evidencia |
|---|---|---|---|
| AC-02 | Alta, parcela con cuatro vértices y ficha en móvil | **Pasa** para el recorrido comprobado | Guardado visible y «4 vértices registrados» en ficha. Mapa base externo no configurado. |
| AC-04 | Crear tarea y completarla desde agenda móvil | **Pasa** para el recorrido comprobado | Estado completado tras `PATCH /api/tasks/{id}`. Asignación a persona no implementada. |
| AC-03, AC-06, AC-07 | Cosecha de 10 kg vinculada a cultivo concreto | **Pasa** para el recorrido del segundo pase | La actividad guardada contiene el `planting_id` elegido y `quantity_unit=kg`. |
| AC-08 | Artículo por lotes, entrada ligada a cosecha y salida | **Pasa** para este recorrido | 6 kg de entrada, 2 kg de salida y 4 kg de saldo; dos movimientos y origen de cosecha conservado. La relación lote → línea de venta sigue pendiente. |
| AC-08 | Artículo con mínimo 0 y stock 0 | **Pasa** para coherencia de alerta del primer pase | Dashboard muestra una alerta; almacén muestra «Reponer». |
| AC-09 | Cliente, pedido de dos líneas y cobro parcial manual | **Pasa** para el recorrido comprobado | Pedido y «Cobro parcial» visibles; no se procesó dinero real. |
| AC-05 | Tiempo por parcela | **Ejecutado en piloto familiar el 24/10/2026** | En una base temporal se crearon dos parcelas con distintas coordenadas. El carrusel mostró temperatura, lluvia y viento reales de Open-Meteo para ambas, con atribución visible. No se ensayó proveedor comercial. |
| AC-15 | Menú móvil cerrado, abierto y cerrado | **Pasa** para exclusión del foco en menú cerrado | `sidebar.inert` cambió `true → false → true` en navegador. Lector de pantalla completo no ejecutado. |
| AC-01, AC-10, AC-11, AC-12, AC-13 | Invitaciones, aislamiento, roles, suscripciones, exportación | **No ejecutado en interfaz** | Requieren casos específicos y, para suscripción, proveedor configurado. La lectura de código no equivale a prueba de paso. |

## Evolución de hallazgos

### Cerrado en segundo pase · H-01 Actividad ligada a cultivo

El formulario exige elegir un cultivo activo de la parcela cuando lo hay; la API valida que `planting_id` pertenece a ella (`web/assets/app.js:169–179`; `app/main.py:543–560` en la versión del segundo pase). **Verificado en navegador:** la cosecha de 10 kg se guardó con el `planting_id` elegido y unidad `kg`, y apareció en el historial. No se probó el caso de dos cultivos simultáneos en la misma parcela ni cierre de campaña.

### Parcialmente cerrado · H-02 Lote desde cosecha hasta almacén; venta pendiente

**Verificado en navegador y API local:** una entrada de 6 kg conservó el identificador de cosecha y el código `QA-LOTE`; una salida de 2 kg dejó 4 kg de saldo y ambos movimientos fueron consultables (`web/assets/app.js:220–253`; `app/main.py:584–657` en la versión del segundo pase). **Brecha que sigue abierta:** crear un pedido con tomate de ese lote. Las líneas de pedido sólo contienen descripción, cantidad y precio, sin identificador de lote; no se puede recorrer lote → cliente/venta. La propia vista de almacén lo indica como pendiente (`web/assets/app.js:223`). Prioridad **alta** para la trazabilidad completa solicitada.

### Alto · H-03 Preparación comercial de suscripciones incompleta

**Reproducción:** abrir Administración como propietario. Se ve plan y estado; si se configura Stripe aparece «Contratar plan» y llama a `/api/billing/checkout` (`web/assets/app.js:130`, `web/assets/app.js:147`). **Esperado:** planes y límites aplicados, administración del ciclo de suscripción y verificación de cobro (AC-12). **Observado por inspección:** `app/main.py:791–882` sólo ofrece un precio `starter` y actualiza estado desde eventos; no hay límites de plan, portal de cambio/cancelación ni cobro real comprobado. La UI puede servir para probar un checkout configurado, pero no acredita un SaaS listo para vender. El alta de colaboradores también crea una contraseña temporal inmediata en vez de una invitación caducable (AC-01; `app/main.py:969–982`).

### Corregido por inspección, pendiente de prueba específica · H-04 Cultivo activo en ficha

La vista de Parcelas carga `plantings` y `openPlot()` muestra las siembras activas de la parcela (`web/assets/app.js:86`, `web/assets/app.js:219`). El segundo pase creó el cultivo por API para probar el historial, pero no volvió a abrir la ficha; no se declara verificación visual de este cambio.

### Medio · H-05 Asignación de tareas pendiente

**Reproducción prevista:** crear dos trabajadores y una tarea. El formulario y `TaskInput` todavía carecen de responsable; cualquiera con rol de campo puede marcarla completada. La API actual incorpora una alerta de vencimiento con destino Agenda y la UI un botón «Ver detalle» (`app/main.py:397–418`, `web/assets/app.js:108`), corregidos por inspección pero no probados en navegador en este pase. La asignación sigue abierta para AC-04.

### Medio · H-06 Calendario móvil poco explorable

**Reproducción prevista:** abrir Agenda en móvil con varias tareas un mismo día. Por debajo de 650 px los títulos se reducen a puntos de 5 px y el día no se puede abrir; más de dos tareas se resume en `+n` sin recorrido desde el calendario (`web/assets/styles.css`, regla `@media(max-width:650px)`; `web/assets/app.js:124`). La lista lateral sí conserva títulos. `todayISO()` ya calcula la fecha civil local (`web/assets/app.js:25`), por lo que la discrepancia UTC del primer pase se considera corregida por inspección.

### Medio · H-07 Edición del trazado limitada

**Reproducción:** al dibujar una parcela, marcar un vértice equivocado. El mapa añade puntos al hacer clic; la barra sólo permite borrar todo y el campo JSON permite corrección manual (`web/assets/app.js:185–190`, `web/assets/app.js:269–271`). **Esperado:** mover un vértice o deshacer el último paso sin rehacer el trazado; alternativa accesible para quien no use puntero (AC-02, AC-15). **Observado por inspección:** la corrección directa sobre mapa y deshacer no existen. La alternativa JSON evita bloqueo total, pero exige editar coordenadas a mano.

### Cerrado en segundo pase · H-08 Menú móvil fuera de pantalla

**Verificado en navegador móvil:** `#sidebar.inert` vale `true` cerrado, `false` abierto y `true` tras cerrar con el botón. El código mantiene `aria-expanded` en sincronía y devuelve el foco al botón de menú (`web/assets/app.js:57–64`). No se realizó un pase completo con lector de pantalla.

## Límites de esta revisión

La comprobación de navegador cubre caminos felices con una única empresa propietaria y datos sintéticos. No verifica permisos entre empresas, pagos, recuperación de respaldo, datos meteorológicos, cartografía de producción, compatibilidad de lectores de pantalla ni uso en producción. Las reproducciones no ejecutadas se etiquetan como tales. Para cerrar AC-10/11 hay que ejecutar pruebas con dos empresas y cada rol; para AC-12, webhooks firmados y estados duplicados; para AC-15, prueba de teclado y lector de pantalla sobre la interfaz final.

## Tercer pase local · pedido vinculado a lote (24/10/2026)

Tras actualizar `E:\mowApp`, la suite de su copia pasó **7/7** y `node --check` pasó. En el navegador local de escritorio, con cuenta y datos sintéticos, se creó «Cliente QA trazabilidad» y un pedido de 5 kg del artículo «Tomate Raf» desde el lote `RAF-2026-10`. El detalle del pedido mostró artículo, lote, cantidad, unidad y precio; almacén pasó de 50 a 45 kg; el historial mostró un movimiento de −5 kg con enlace que abrió el mismo pedido. También quedó visible el aviso de que aún no hay anulación o devolución automática.

La prueba automatizada adicional verificó pedido mixto con una línea vinculada y una libre, reintento con clave de operación, rechazo de saldo agregado insuficiente, aislamiento entre empresas y rol comercial sin permiso para ajustes de stock libres. No fue una prueba concurrente real en PostgreSQL. El vínculo lote → pedido queda **comprobado para pedidos nuevos**, pero H-02 no se considera cerrado para el ciclo completo porque faltan anulación, devolución y correcciones auditadas. Este tercer pase no repitió el ensayo móvil del formulario nuevo ni una prueba con lector de pantalla.
