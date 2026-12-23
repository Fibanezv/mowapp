# Roadmap

Paso de la versión actual a Angular + Tailwind y TypeScript, y desarrollo hasta tener la aplicación completa. El alcance de cada módulo está en [ANALISIS-FUNCIONAL.md](ANALISIS-FUNCIONAL.md) y el diseño técnico en [ARQUITECTURA-OBJETIVO.md](ARQUITECTURA-OBJETIVO.md).

## Enfoque

- **Se reescribe por módulos completos**, de la base de datos a la pantalla. No se traduce primero todo el backend y luego toda la interfaz.
- **La versión en Python queda congelada**: sigue en marcha y solo recibe arreglos graves. No se le añaden los CRUD que faltan, porque habría que hacerlos dos veces.
- **El cambio se hace al terminar la fase 4**, cuando la nueva cubre y supera a la actual.

**Una tarea está terminada** cuando cumple la lista de «al 100 %» de [FICHA.md](FICHA.md) y pasa lint, compilación y pruebas.

## Resumen

| Fase | Resultado | Estado |
|---|---|---|
| 0. Cimientos | Monorepo que arranca, con base de datos, pruebas y componentes base | Pendiente |
| 1. Acceso y equipo | Entrar y gestionar empresa, usuarios y roles | Pendiente |
| 2. Campo | Fincas, parcelas, cultivos, campañas, tareas, labores y cosechas | Pendiente |
| 3. Almacén | Artículos, lotes, movimientos e insumos conectados con labores | Pendiente |
| 4. Ventas y panel | Clientes, pedidos, cobros y panel. **Iguala y supera la versión actual** | Pendiente |
| 5. Producto completo | Compras, costes, informes, avisos, documentos y previsión | Pendiente |
| 6. Cambio y cierre | Datos migrados, versión nueva en producción y Python retirado | Pendiente |

La fase 6 puede empezar al acabar la 4; la 5 puede continuar después.

## Fase 0 · Cimientos

- [ ] **0.1** Actualizar Node a 24.15 o superior y fijar versiones (`.nvmrc`, `engines`)
- [ ] **0.2** Monorepo: `apps/web`, `apps/api`, `packages/shared`; TypeScript estricto, ESLint y Prettier
- [ ] **0.3** MySQL local con Docker Compose; Prisma con la primera migración a partir del esquema actual
- [ ] **0.4** Prueba técnica de Prisma con MySQL: bloqueo de fila, decimales y transacciones
- [ ] **0.5** API base: errores uniformes, validación Zod, paginación, documentación OpenAPI y `/health`
- [ ] **0.6** Angular con Tailwind: tema con la identidad actual, menú lateral y navegación móvil
- [ ] **0.7** Componentes base: tabla con filtros, formulario, diálogo, confirmación, avisos y estados vacío, carga y error
- [ ] **0.8** Integración continua en GitHub: lint, compilación y pruebas
- [ ] **0.9** Datos de ejemplo: una explotación ficticia completa

**Se da por buena si** un comando levanta todo en local y otro ejecuta todas las pruebas.

## Fase 1 · Acceso y equipo

- [ ] **1.1** Sesión, CSRF, límite de intentos y cambio de contraseña, con los hashes actuales
- [ ] **1.2** Permisos por rol definidos una vez en `shared` y usados por API e interfaz
- [ ] **1.3** Aislamiento por empresa, con una batería de pruebas que se aplica a cada recurso nuevo
- [ ] **1.4** Perfil: editar datos, ver y cerrar sesiones
- [ ] **1.5** Empresa: datos, unidades y preferencias
- [ ] **1.6** Equipo: alta, cambio de rol, baja, reactivación y restablecer contraseña *(F10)*
- [ ] **1.7** Auditoría automática en cada escritura
- [ ] **1.8** Crear la primera empresa por comando, sin registro público

**Se da por buena si** dar de baja a alguien corta su acceso al momento y siempre queda al menos un propietario.

## Fase 2 · Campo

- [ ] **2.1** Fincas: CRUD
- [ ] **2.2** Parcelas: CRUD, archivado, ficha con historial y mapa general
- [ ] **2.3** Editor de mapa: mover, deshacer y borrar vértices, con superficie en vivo *(F14)*
- [ ] **2.4** Catálogo de cultivos y variedades
- [ ] **2.5** Campañas: CRUD, cierre y reapertura
- [ ] **2.6** Siembras y plantaciones: CRUD, estados y cultivos permanentes *(F1)*
- [ ] **2.7** Tareas: CRUD, responsable, estados, reapertura y repetición *(F7, F8)*
- [ ] **2.8** Agenda: mes, semana y lista; mover tareas arrastrando
- [ ] **2.9** Labores: CRUD con formulario según el tipo, filtros y paginación *(F5, F6)*
- [ ] **2.10** Completar una tarea creando su labor
- [ ] **2.11** Cosechas como registro propio, con calidad y destino
- [ ] **2.12** Vista «Hoy» para móvil: mis tareas y registro rápido

**Se da por buena si** desde el móvil se completa una tarea y su labor aparece en la ficha de la parcela.

## Fase 3 · Almacén

- [ ] **3.1** Artículos: CRUD, categorías, unidad, mínimo y coste *(F12)*
- [ ] **3.2** Movimientos: entrada, salida, ajuste y anulación
- [ ] **3.3** Lotes: ficha con origen, saldo, caducidad y recorrido
- [ ] **3.4** Cosecha → entrada en almacén en un paso
- [ ] **3.5** Insumos de una labor descuentan stock; editarla o anularla lo compensa *(F2)*
- [ ] **3.6** Pruebas de concurrencia reales sobre MySQL

**Se da por buena si** dos salidas simultáneas nunca dejan saldo negativo y anular deja el stock como estaba.

## Fase 4 · Ventas y panel

- [ ] **4.1** Clientes: CRUD, datos fiscales, direcciones, historial y saldo
- [ ] **4.2** Pedidos: borrador, edición, confirmación con reserva, entrega y anulación *(F4)*
- [ ] **4.3** Venta de artículos con y sin lote *(F3)*
- [ ] **4.4** Devoluciones con vuelta al almacén
- [ ] **4.5** Cobros: parciales, forma de pago, vencimiento y anulación
- [ ] **4.6** Panel por periodo y campaña, con enlaces al detalle
- [ ] **4.7** Tiempo actual por parcela, equivalente al de ahora
- [ ] **4.8** Recorrido completo en Playwright: parcela → siembra → labor → cosecha → lote → pedido → cobro

**Se da por buena si** pasa 4.8 y los comportamientos de las 8 pruebas actuales están cubiertos. Las de suscripción se dejan fuera.

## Fase 5 · Producto completo

- [ ] **5.1** Proveedores y compras con recepción en almacén
- [ ] **5.2** Gastos y coste de mano de obra e insumos por parcela y cultivo
- [ ] **5.3** Informes: producción por hectárea, horas, agua, costes y margen *(F15)*
- [ ] **5.4** Previsión de 7 días y avisos de helada, lluvia y viento *(F13)*
- [ ] **5.5** Centro de notificaciones
- [ ] **5.6** Fotos y documentos adjuntos
- [ ] **5.7** Tratamientos con plazo de seguridad; contrastar antes los requisitos legales
- [ ] **5.8** Riego e incidencias con seguimiento
- [ ] **5.9** Recuento de almacén
- [ ] **5.10** Entregas parciales y albarán en PDF
- [ ] **5.11** Consulta de auditoría *(F11)* y buscador global
- [ ] **5.12** Exportar CSV, copia completa e importación inicial
- [ ] **5.13** Maquinaria y tarifas de precios

## Fase 6 · Cambio y cierre

- [ ] **6.1** Script de migración de datos, repetible, con comparación de recuentos y saldos *(F9: revisar fechas inválidas)*
- [ ] **6.2** Copia de seguridad y restauración ensayadas
- [ ] **6.3** Despliegue en un subdominio de pruebas y validación con la familia
- [ ] **6.4** Cambio definitivo, con vuelta atrás preparada
- [ ] **6.5** Retirar el código Python y actualizar la documentación
- [ ] **6.6** Revisión de seguridad y accesibilidad

## Después

Registro público, landing, planes y cobro de suscripciones, invitaciones por correo, uso sin conexión, sensores y facturación fiscal.
