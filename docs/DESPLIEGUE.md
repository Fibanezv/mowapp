# Despliegue de la versión actual (Python)

Guía genérica. Los datos concretos del servidor no están en el repositorio: se guardan en local, en `privado/`, que git ignora.

## Requisitos

Un servidor Linux con Python 3.12, MySQL 8 y un proxy inverso con HTTPS.

## Pasos

1. Genera el paquete con `python scripts/package_cloudpanel.py`. Crea `dist/mowapp-cloudpanel.zip` con `app/`, `web/` y `requirements.txt`.
2. Extrae el ZIP en la carpeta del sitio. La raíz pública del proxy debe ser la carpeta `web/`, y las peticiones a la aplicación van al proceso Python.
3. Crea el entorno virtual e instala `requirements.txt`.
4. Define las variables en un archivo de entorno que solo pueda leer el administrador, fuera de la carpeta del sitio:

   | Variable | Valor |
   |---|---|
   | `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_HOST`, `MYSQL_PORT` | Conexión a la base de datos |
   | `PUBLIC_BASE_URL` | Dirección HTTPS exacta; si no coincide aparece «Origen no permitido» |
   | `SESSION_SECURE` | `true` |
   | `COMMERCIAL_MODE` | `false` |

   No definas `DATABASE_URL` si usas `MYSQL_*`.
5. Ejecuta `uvicorn app.main:app` como servicio, escuchando solo en `127.0.0.1` y con un usuario sin privilegios.
6. Comprueba `/api/health`, la portada y `/assets/app.js`.

## Actualizar

Copia la base de datos y guárdala fuera del servidor, extrae el paquete nuevo sin borrar el entorno virtual, reinstala dependencias si cambiaron y reinicia el servicio. No hay migraciones: una versión que cambie tablas necesita un procedimiento propio.

## Seguridad

La base de datos y el puerto interno de la aplicación no se exponen a Internet. Las contraseñas, direcciones y usuarios del servidor nunca se escriben en este repositorio.
