# Análisis funcional: qué hay y qué falta

Revisión del código del 23/12/2026 (`app/main.py`, `app/models.py`, `web/assets/app.js`). Las tareas que resuelven cada carencia están en [ROADMAP.md](ROADMAP.md).

## Diagnóstico

**La aplicación solo permite dar de alta y listar.** En toda la API no hay ninguna ruta `PUT` ni `DELETE`, y el único `PATCH` cambia el estado de una tarea. Si te equivocas al crear una parcela, un cliente o un pedido, no puedes corregirlo.

| Recurso | Crear | Listar | Detalle | Editar | Archivar o borrar |
|---|:-:|:-:|:-:|:-:|:-:|
| Parcelas | ✅ | ✅ | ✅ | ❌ | ❌ |
| Campañas | ✅ | ✅ | ❌ | ❌ | ❌ |
| Siembras | ✅ | ✅ | ❌ | ❌ | ❌ |
| Tareas | ✅ | ✅ | ❌ | Solo estado | ❌ |
| Labores | ✅ | ✅ (200 máx.) | ❌ | ❌ | ❌ |
| Artículos de almacén | ✅ | ✅ | ✅ | ❌ | ❌ |
| Movimientos de stock | ✅ | ✅ | ❌ | No procede | Sin anulación |
| Clientes | ✅ | ✅ | ❌ | ❌ | ❌ |
| Pedidos | ✅ | ✅ | ✅ | ❌ | Sin anulación |
| Cobros | ✅ | ✅ | ❌ | No procede | Sin anulación |
| Equipo | ✅ | ✅ | ❌ | ❌ | ❌ |
| Empresa | Al registrarse | Nombre | ❌ | ❌ | ❌ |

## Fallos y huecos concretos

| # | Problema | Consecuencia |
|---|---|---|
| F1 | Una siembra nace `active` y nada puede cambiarla | No se cierra un cultivo; la parcela lo arrastra para siempre y obliga a elegirlo en cada labor |
| F2 | Una labor de tipo «insumo» no toca el almacén | El stock de abonos y tratamientos no es real |
| F3 | Un pedido solo descuenta artículos con control por lotes | Vender un artículo general no baja sus existencias |
| F4 | El pedido descuenta stock al crearse y no se puede anular | Un error obliga a inventar un movimiento manual |
| F5 | El listado de labores corta en 200 sin avisar | Desaparece historial de la vista |
| F6 | No hay búsqueda, filtros ni paginación en ningún listado | Inmanejable con datos reales |
| F7 | La interfaz no ofrece «En curso», y una tarea completada sale de la lista sin poder reabrirse | La API lo admite, pero no se puede usar |
| F8 | Las tareas no tienen responsable | No sirve para repartir trabajo |
| F9 | Las fechas se guardan como texto y sin validar | Se aceptan fechas imposibles o un fin anterior al inicio |
| F10 | A un miembro no se le puede cambiar el rol, dar de baja ni restablecer la contraseña | Riesgo de acceso cuando alguien deja el equipo |
| F11 | La auditoría se graba, pero no se puede consultar | No responde a «¿quién cambió esto?» |
| F12 | Un artículo con mínimo 0 y stock 0 cuenta como alerta | Avisos falsos en el panel |
| F13 | El tiempo solo muestra el momento actual | No ayuda a planificar la semana |
| F14 | El trazado del mapa no permite mover ni deshacer un punto | Hay que empezar de cero |
| F15 | Sin costes ni informes | No se sabe qué cultivo compensa |

## Módulos necesarios

Prioridad: **A** imprescindible, **B** completa el producto, **C** mejora posterior.

### Base

| Módulo | Qué debe hacer | Hoy | Prior. |
|---|---|---|:-:|
| Acceso y perfil | Entrar, salir, cambiar contraseña, editar perfil, ver y cerrar sesiones | Parcial | A |
| Empresa | Editar datos, unidades y preferencias | Falta | A |
| Equipo y permisos | Alta, cambio de rol, baja, reactivación, restablecer contraseña | Solo alta | A |
| Auditoría | Consultar quién hizo qué, con filtros | Solo se graba | B |
| Buscador global | Encontrar parcelas, clientes, pedidos o lotes | Falta | B |
| Notificaciones | Avisos internos de tareas, stock, tiempo y cobros | Solo dos alertas | B |
| Documentos y fotos | Adjuntar a parcelas, labores, incidencias, compras y pedidos | Falta | B |

### Campo

| Módulo | Qué debe hacer | Hoy | Prior. |
|---|---|---|:-:|
| Fincas | Agrupar parcelas por explotación | Falta | A |
| Parcelas | CRUD, mapa editable, vista de todas en un mapa, referencia catastral o SIGPAC, suelo y riego | Parcial | A |
| Catálogo de cultivos | Cultivos y variedades sin escribirlos a mano cada vez | Texto libre | A |
| Campañas | CRUD, abrir, cerrar y comparar | Solo alta | A |
| Siembras y plantaciones | CRUD, estados, número de plantas, marco, cultivos permanentes | Solo alta | A |
| Tareas y agenda | CRUD, responsable, estados, repetición, calendario, pasar a labor hecha | Parcial | A |
| Labores | CRUD con campos propios por tipo, personas, horas, máquina e insumos | Parcial | A |
| Riego | Registro por parcela y consumo acumulado | Un campo de litros | B |
| Tratamientos | Producto, dosis, motivo, superficie y plazo de seguridad | Falta | B |
| Incidencias | Gravedad, estado, fotos y resolución | Nota de texto | B |
| Cosechas | Registro propio con calidad, destino y entrada directa a lote | Tipo de labor | A |
| Tiempo | Previsión de 7 días, lluvia acumulada y avisos de helada, viento o lluvia | Solo actual | B |
| Maquinaria | Inventario, uso y mantenimientos | Falta | C |

### Almacén y compras

| Módulo | Qué debe hacer | Hoy | Prior. |
|---|---|---|:-:|
| Artículos | CRUD, categorías (insumo, cosecha, material), coste y mínimo | Parcial | A |
| Movimientos | Entrada, salida, ajuste y anulación, con origen | Parcial | A |
| Lotes | Ficha con origen, saldo, caducidad y recorrido completo | Parcial | A |
| Recuento | Contar y regularizar diferencias | Falta | B |
| Proveedores y compras | CRUD, recepción que entra en almacén y coste | Falta | B |
| Gastos | Registro por categoría, parcela o cultivo | Falta | B |

### Ventas

| Módulo | Qué debe hacer | Hoy | Prior. |
|---|---|---|:-:|
| Clientes | CRUD, datos fiscales, direcciones, notas, historial y saldo | Parcial | A |
| Pedidos | Borrador, confirmado, entregado y anulado; edición y devoluciones | Parcial | A |
| Entregas | Entrega parcial y albarán en PDF | Falta | B |
| Cobros | Parciales, forma de pago, vencimiento y anulación | Parcial | A |
| Precios | Tarifa por artículo o cliente | Falta | C |

### Análisis

| Módulo | Qué debe hacer | Hoy | Prior. |
|---|---|---|:-:|
| Panel | Indicadores por periodo y campaña que enlazan al detalle | Básico | A |
| Informes | Producción por hectárea, horas, agua, costes y margen por cultivo | Falta | B |
| Exportar e importar | CSV por listado, copia completa e importación inicial | Solo JSON | B |

## Reglas de negocio

- **Borrar o archivar:** se borra solo lo que nunca se ha usado. Lo que tiene historial se archiva, deja de salir en los formularios y se puede recuperar.
- **Stock:** el saldo es la suma de movimientos. Anular crea el movimiento contrario y enlaza ambos.
- **Pedido:** `borrador → confirmado → entregado`. El stock se reserva al confirmar y se descuenta al entregar. Anular libera la reserva; devolver crea una entrada.
- **Cobro:** no supera el saldo del pedido. Anularlo conserva el registro.
- **Labor:** los insumos usados descuentan almacén en la misma operación. Editarla compensa la diferencia.
- **Cosecha:** no puede entrar en almacén más cantidad de la cosechada.
- **Campaña cerrada:** solo lectura, salvo que el propietario la reabra.
