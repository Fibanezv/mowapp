# Estado de Mowapp — 23/12/2026

## Situación

- **Versión actual (Python):** piloto familiar privado, desplegado en un servidor propio. Queda congelada: solo arreglos graves.
- **Versión nueva (Angular + Tailwind + TypeScript):** diseñada, sin empezar. El plan está en [ROADMAP.md](ROADMAP.md).

## Qué hace la versión actual

- Empresas, miembros y roles; contraseña temporal con cambio obligatorio.
- Parcelas con polígono, superficie y mapa; campañas y siembras.
- Tareas con calendario y registro de labores, riego, insumos, incidencias y cosechas.
- Almacén con lotes y origen de cosecha; clientes, pedidos y cobros parciales.
- Tiempo actual por parcela, panel básico y exportación JSON.

**Limitación principal:** solo permite crear y listar; casi nada se puede editar ni borrar. El detalle está en [ANALISIS-FUNCIONAL.md](ANALISIS-FUNCIONAL.md).

## Verificado el 23/12/2026

- Las 8 pruebas de `tests/test_core.py` pasan con Python 3.12.10 y SQLite.
- La aplicación arranca en local y sirve portada, recursos y `/api/health`.
- `dist/mowapp-cloudpanel.zip` es idéntico al código de `app/`, `web/` y `requirements.txt`.

## Sin comprobar

- Si el servidor tiene ya la versión con el mapa de OpenFreeMap.
- Los recorridos completos sobre MySQL: las pruebas usan SQLite.
- La restauración de una copia de seguridad.
