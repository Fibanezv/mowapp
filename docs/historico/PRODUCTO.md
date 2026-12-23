# Mowapp · propuesta de producto y experiencia inicial

Estado: **documento de alcance** (propuesto el 23-10-2026; revisado el 23-12-2026). El estado real del piloto está en ../ESTADO.md. Fuente: encargo del usuario en este chat. No se han realizado entrevistas, pruebas con usuarios, validación de mercado ni revisión normativa. No existe una interfaz examinada dentro de este encargo.

El coordinador ha identificado en `E:\mowapp` dos repositorios previos, `ng-trufas` y `ms-trufas`, descritos como prototipo agrícola. Este análisis no los ha inspeccionado ni modificado. Antes de decidir componentes, alcance reutilizable o arquitectura, el equipo debe evaluarlos como referencia y preservar su contenido y trabajo local. La primera entrega será un corte verificable del producto; no se presupone un SaaS completo y vendible de forma inmediata.

## Problema, público y resultado

Mowapp reúne en un mismo lugar la ubicación de las parcelas, la actividad de los cultivos, las tareas, el agua y otros insumos, las existencias y la venta de lo cosechado. Se dirige inicialmente a pequeñas y medianas explotaciones que hoy registran esa información en calendarios, hojas y aplicaciones separadas. Debe permitir al responsable ver qué ocurre y qué requiere atención; a quien trabaja en campo, registrar una acción con pocos pasos; y a administración, consultar existencias, pedidos y cobros. La hipótesis de valor es reducir pérdidas de información y tiempo de coordinación. Requiere validación posterior con usuarios reales.

**Supuestos de alcance:** aplicación web adaptable a móvil; una cuenta de empresa puede gestionar varias explotaciones y ubicaciones; idioma inicial español; medidas configurables, zona horaria por empresa y moneda definida por empresa. Las alertas meteorológicas dependen de la disponibilidad y condiciones de una fuente externa. Estos supuestos pueden revisarse sin modificar las skills genéricas.

## Primera versión comercial viable

La primera entrega útil permite dar de alta una empresa, delimitar una parcela, planificar una labor, registrarla en campo y consultar el impacto en el panel, además de registrar existencias y un pedido. Una versión apta para vender necesita completar además permisos por empresa, historial recuperable, planes y límites aplicados, cobro de la suscripción, respaldo y operación documentada. El cobro real y la publicación dependen de proveedor, credenciales y autorización; no deben darse por completados por una interfaz de planes.

| Prioridad | Capacidad | Decisión de alcance y coste operativo |
|---|---|---|
| P0 | Empresas, invitaciones y roles | Aislamiento obligatorio; tres roles iniciales: propietario, responsable y operario. Menos complejidad que permisos personalizados. |
| P0 | Explotaciones, parcelas, campañas y cultivos | Una parcela conserva geometría e historial; un cultivo pertenece a una campaña y una parcela. |
| P0 | Dashboard y calendario | Indicadores de tareas, actividad, riego, cosecha y existencias bajas; tareas con estados y alertas configurables. |
| P0 | Tiempo por ubicación | Tarjetas deslizables por ubicación vinculada a parcelas, con fecha de actualización, previsión breve y acceso a detalle. La ausencia de datos se muestra explícitamente. Controlar peticiones y cache para limitar coste. |
| P0 | Cuaderno de cultivo | Registrar labores, tiempo invertido, riego, insumos, incidencias y cosecha con fecha, unidad, autor e historial. |
| P0 | Almacén | Artículos, unidades, lotes cuando proceda, entradas, salidas y ajuste con motivo; existencias derivadas de movimientos. |
| P0 | Clientes y ventas | Clientes, pedidos, líneas, estados y cobros registrados manualmente; relación opcional de cosecha/lote con venta. Facturación fiscal fuera del MVP. |
| P0 | Planes y suscripciones | Plan, límites, estado de suscripción y administración. Integración con proveedor de pago antes de comercializar; no guardar tarjetas. |
| P0 | Exportación y operación | Exportar datos propios en formato utilizable, respaldo y recuperación documentados, registro de errores y configuración de servicios. |
| P1 | Diferenciadores de alto valor | Agenda sugerida desde vencimientos y condiciones meteorológicas, costes y rendimiento por cultivo, alertas de agua y stock, vista de trabajo diario para móvil. Reglas explicables y configurables. |
| Posterior | Necesita más validación | Uso sin conexión, sensores IoT, recomendaciones agronómicas automáticas, contabilidad/facturación fiscal, marketplace y predicción con IA. |

### Jerarquía y navegación propuestas

Navegación principal: **Inicio**, **Agenda**, **Campo** (explotaciones, parcelas, campañas, cultivos), **Almacén**, **Ventas** (clientes, pedidos, cobros), **Informes** y **Configuración** (equipo, planes, empresa). En móvil, Inicio, Agenda, Campo y un botón destacado **Registrar** tienen acceso inmediato; el resto va en un menú accesible. El nombre de la ubicación acompaña siempre al dato meteorológico para no confundir parcelas cercanas o distantes.

Inicio prioriza: (1) incidencias y tareas vencidas, (2) acciones de hoy y próximos días, (3) indicadores con periodo y unidad visibles, (4) tarjetas meteorológicas por ubicación, (5) actividad reciente. El calendario permite cambiar entre agenda y mes, filtrar por explotación y responsable, y abrir una tarea sin perder el contexto. Los indicadores no mezclan campañas ni unidades; cada uno lleva a su detalle.

### Recorridos principales

1. **Alta y primera configuración:** crear empresa → elegir unidad, zona horaria y plan → crear explotación y su ubicación → invitar equipo → entrar en un Inicio vacío que explique cómo registrar primera parcela. Si el pago está pendiente, el estado y las limitaciones son visibles; un fallo de invitación o pago permite reintentar sin duplicar la empresa.
2. **Parcela en mapa:** Campo → explotación → nueva parcela → buscar lugar o centrar mapa → dibujar polígono ajustable → confirmar superficie estimada y nombre → guardar → ficha con mapa, ubicación, campañas y acciones. Un error de geometría señala qué corregir; el usuario puede volver a editar. El mapa conserva sus datos aunque falle la capa cartográfica externa.
3. **Trabajo diario:** Inicio/Agenda → abrir tarea por cultivo → ver ubicación, fecha, prioridad e instrucciones → marcar en curso/completada → registrar labor, duración, agua o insumo si corresponde → revisar resumen → guardar. Tras guardar aparece en el historial del cultivo y cambia el indicador relacionado. Si se pierde conexión, el formulario preserva lo escrito en la sesión y comunica que no se guardó; el modo sin conexión completo queda para fase posterior.
4. **Tiempo por cultivo:** Inicio → deslizar tarjetas con controles visibles → elegir ubicación → ver condiciones actuales, previsión y sello de actualización → abrir parcelas asociadas. No sustituir los valores anteriores en silencio cuando falle el proveedor; mostrar indisponibilidad o datos desactualizados con su fecha. Evitar afirmar que una tarea es segura o recomendable sólo por la previsión.
5. **Del campo a la venta:** registrar cosecha → entrada de lote al almacén → salida vinculada a pedido de cliente → registrar cobro parcial o total → consultar trazabilidad y saldo. Las correcciones se hacen con movimientos o eventos auditables, sin alterar silenciosamente cantidades anteriores.
6. **Administración SaaS:** propietario → invitar/quitar acceso → consultar uso y límites del plan → cambiar plan o gestionar pago → recibir confirmación del proveedor → verificar estado aplicado en Mowapp. El operario no ve datos comerciales ni puede cambiar plan.

### Estados e interacción

- En listas, panel, mapa, tiempo y agenda: distinguir **cargando**, **vacío**, **error recuperable**, **sin permiso** y **contenido disponible**. El estado vacío ofrece la acción que lo resuelve cuando el rol puede ejecutarla.
- Formularios: campos obligatorios señalados antes de enviar, errores junto al campo y un resumen accesible; conservar entradas ante fallo. Para operaciones sobre existencias, mostrar cantidad y unidad antes de confirmar.
- Tarjetas meteorológicas: botones anterior/siguiente, posición «2 de 4», acceso por teclado y gestos táctiles; no avance automático. El desplazamiento no debe ocultar la ubicación o las unidades.
- Mapa: dibujar, mover vértices, deshacer, eliminar y guardar; alternativa mediante introducción de coordenadas o archivo compatible en fase posterior si el componente de dibujo no resulta operable para ciertos usuarios. Controles con nombre accesible y foco visible. La ficha ofrece ubicación y superficie también como texto, sin depender únicamente del color o de la forma del polígono.
- Fechas y cantidades: mostrar zona horaria, unidad y formato local; rechazar valores imposibles y explicar por qué. Los mensajes de éxito anuncian el cambio y enlazan al elemento actualizado.
- En pantalla estrecha se mantiene una acción primaria visible por vista. Tablas de almacén y pedidos se transforman en filas/tarjetas con identificador, estado, cantidad y acción sin desplazamiento horizontal obligatorio.

## Criterios de aceptación para desarrollo y QA

Todos los criterios son **propuestos y pendientes de ejecución**. Un resultado observable debe comprobarse tanto en escritorio como en móvil cuando incluya interacción de usuario.

| ID | Entrada y acción | Resultado y error relevante |
|---|---|---|
| AC-01 | Propietario crea empresa e invita usuario con rol. | El invitado accede sólo a su empresa y permisos; una invitación caducada se rechaza y puede reenviarse. |
| AC-02 | Usuario con acceso crea explotación y dibuja polígono válido. | La ficha muestra el polígono y superficie estimada; polígono inválido o fuera de límites aceptados produce error corregible sin perder nombre ni puntos. |
| AC-03 | Responsable crea campaña/cultivo vinculado a parcela. | Ficha muestra campaña, parcela, estado e historial; no se aceptan asociaciones con otra empresa. |
| AC-04 | Responsable crea tarea con fecha, responsable y cultivo; operario la completa. | Agenda, ficha e indicador de pendientes reflejan el mismo estado; un operario sin asignación no puede cambiar tareas ajenas si esa restricción se adopta en permisos. |
| AC-05 | Usuario cambia de tarjeta meteorológica y abre una ubicación. | Nombre, hora de actualización, unidades y periodo permanecen visibles; si falla fuente externa, aparece estado claro sin valores presentados como actuales. |
| AC-06 | Operario registra labor de 2 h, riego de 300 L e insumo de 1 kg. | Historial presenta tres registros con fecha, autor, cantidades y unidades; valores negativos o unidad ausente se rechazan. |
| AC-07 | Usuario registra incidencia y después cosecha en cultivo. | Ambos eventos quedan vinculados al cultivo y visibles por orden temporal; una corrección conserva rastro del valor anterior. |
| AC-08 | Responsable registra entrada de 100 kg de lote y salida de 30 kg. | Stock resultante es 70 kg y trazabilidad enlaza movimientos; salida de 80 kg adicional se rechaza o requiere flujo explícito de stock negativo configurado, nunca ocurre silenciosamente. |
| AC-09 | Usuario comercial autorizado crea pedido con dos líneas y anota cobro parcial. | El pedido muestra total, cobrado, saldo y estado; un cobro superior al saldo requiere confirmación y tratamiento explícito. |
| AC-10 | Usuario de empresa A intenta consultar o modificar recurso conocido de empresa B por URL o API. | Se deniega el acceso y no se revela contenido ni metadatos de B. Debe probarse en todas las entidades, exportaciones y archivos. |
| AC-11 | Operario intenta cambiar plan, invitar propietario o consultar cobros. | Acceso denegado tanto en interfaz como en API; las acciones permitidas siguen funcionando. |
| AC-12 | Suscripción pasa de prueba a activa o expirada a través de evento confirmado del proveedor. | Estado y límites cambian una sola vez incluso con evento duplicado; el fallo de comunicación no activa ni cobra dos veces. |
| AC-13 | Propietario solicita exportar sus datos. | Recibe archivo legible con sus entidades y relaciones; jamás incluye datos de otras empresas. |
| AC-14 | Panel carga con tareas vencidas, próximas, stock bajo y varias ubicaciones. | Muestra alertas con enlace a origen, calendario y tarjetas meteorológicas; métricas indican periodo y se actualizan tras cambios pertinentes. |
| AC-15 | Teclado recorre navegación, carrusel, formularios y diálogo de mapa. | Foco visible, nombres entendibles y errores anunciados; ningún paso crítico requiere exclusivamente gesto táctil o color. |

## Orden de trabajo y decisiones abiertas

1. Evaluar `ng-trufas` y `ms-trufas` sin alterarlos, identificar qué puede aprovecharse y registrar brechas frente a estos criterios.
2. Fundamentos de empresa, usuario, permisos y datos separados; prueba de aislamiento desde el inicio.
3. Explotaciones, geometría de parcela, campañas y cultivo; ficha y mapa.
4. Tareas/calendario, registros de campo e historial; dashboard basado en datos reales.
5. Integración meteorológica limitada por ubicación, cache y estados de fallo.
6. Almacén y flujo cosecha → lote → pedido → cobro registrado.
7. Planes, integración de cobro de suscripción, exportación, respaldo y observabilidad; verificación transversal, documentación y preparación de despliegue.

**Decisiones por cerrar al configurar producción:** mercado y jurisdicción comercial, proveedor y coste de mapas/tiempo/pagos, dominio e identidad comercial, precios y límites de planes, política de retención y datos, condiciones y textos legales revisados por profesionales, soporte y canales de atención. Arquitectura debe diseñar interfaces sustituibles para los proveedores externos, pero no fingir que están contratados. Comercialización significa producto operable con cobro y soporte; esta propuesta no equivale a validación de demanda ni a conformidad legal.

## Indicadores para validar la hipótesis tras una prueba real

Tiempo hasta crear primera parcela y primera tarea; porcentaje de tareas cerradas con registro de actividad; frecuencia de consulta del panel y del tiempo por ubicación; discrepancias detectadas en stock; número de incidencias de permisos o aislamiento; tasa de éxito en alta y pago. Se proponen como medidas, no como resultados observados.
