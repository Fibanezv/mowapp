# Mowapp

Gestión agrícola para explotaciones pequeñas y medianas: parcelas, cultivos, labores, almacén y ventas en un mismo sitio, con seguimiento desde la parcela hasta el cliente.

> **En transición.** El código actual es un piloto en Python. Se va a reescribir en **Angular + Tailwind** con backend en **TypeScript**, siguiendo el [roadmap](docs/ROADMAP.md).

## Documentación

| Documento | Contenido |
|---|---|
| [FICHA](docs/FICHA.md) | Objetivo, usuarios, principios y alcance |
| [ANALISIS-FUNCIONAL](docs/ANALISIS-FUNCIONAL.md) | Qué hay, qué falta y reglas de negocio |
| [ARQUITECTURA-OBJETIVO](docs/ARQUITECTURA-OBJETIVO.md) | Stack y diseño de la versión nueva |
| [ROADMAP](docs/ROADMAP.md) | Fases y tareas |
| [ESTADO](docs/ESTADO.md) | Situación actual y comprobaciones |
| [ARQUITECTURA-IMPLEMENTADA](docs/ARQUITECTURA-IMPLEMENTADA.md) · [SEGURIDAD](docs/SEGURIDAD.md) · [DESPLIEGUE](docs/DESPLIEGUE.md) | Versión actual en Python |
| [historico/](docs/historico/) | Propuestas y revisiones anteriores |

## Versión actual en local (Windows PowerShell)

Requiere Python 3.12.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:PUBLIC_BASE_URL = 'http://127.0.0.1:8000'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Abre `http://127.0.0.1:8000`. El primer registro crea la empresa y su propietario; los datos se guardan en `data/mowapp.db`.

Pruebas:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

## Estructura actual

```text
app/        API FastAPI y modelos
web/        Interfaz en JavaScript y MapLibre
tests/      Pruebas de la API
scripts/    Generación del paquete de despliegue
dist/       Paquete de despliegue
docs/       Documentación
```

`.env.example` es una plantilla; la aplicación no lo carga sola. Los datos del servidor y las credenciales no se guardan en el repositorio.
