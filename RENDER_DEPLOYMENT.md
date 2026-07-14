# Despliegue en Render - Laboratorio de Concreto LIMS

Esta guia describe el despliegue recomendado para una prueba piloto en Render.

## Camino recomendado: Blueprint

El repositorio incluye `render.yaml` en la raiz. Con ese archivo, Render puede crear
en pocos clics:

- Backend `laboratorio-concreto-api`.
- Frontend `laboratorio-concreto`.
- PostgreSQL `laboratorio-concreto-db`.
- Disco persistente del backend montado en `/var/data`.
- `SECRET_KEY` generado automaticamente.
- Migraciones y catalogos base ejecutados antes de arrancar el backend.
- Datos piloto cargados una sola vez con `seed_pilot_data --reset-passwords`.

Pasos:

1. Entrar a Render.
2. Seleccionar `New +` -> `Blueprint`.
3. Elegir el repositorio `kknto/laboratorio-concreto`.
4. Confirmar la creacion de los recursos definidos en `render.yaml`.
5. Esperar a que backend y frontend terminen de desplegar.
6. Probar `https://laboratorio-concreto-api.onrender.com/api/health/`.
7. Abrir `https://laboratorio-concreto.onrender.com`.

Si Render asigna URLs diferentes porque el nombre ya existe, actualizar en el
Dashboard estas variables:

- Backend: `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`.
- Frontend: `VITE_API_BASE_URL`.

## Arquitectura

- Backend: Render Web Service `laboratorio-concreto-api`.
- Base de datos: Render PostgreSQL `laboratorio-concreto-db`.
- Frontend: Render Static Site `laboratorio-concreto`.
- Archivos generados: Render Persistent Disk montado en `/var/data`.

No usar el filesystem efimero para PDFs, respaldos o evidencias.

## Camino alterno: configuracion manual

## Backend

Crear un Web Service con:

- Root Directory: `backend`
- Build Command: `./build.sh`
- Pre-Deploy Command: `python manage.py migrate && python manage.py seed_initial_data && python manage.py seed_field_equipment`
- Start Command: `gunicorn concrete_lims.wsgi:application`
- Health Check Path: `/api/health/`
- Persistent Disk Mount Path: `/var/data`
- Persistent Disk Size inicial: `1 GB`

Variables:

```env
SECRET_KEY=<generar valor seguro>
DEBUG=0
DATABASE_URL=<internal database URL de Render Postgres>
ALLOWED_HOSTS=laboratorio-concreto-api.onrender.com
CORS_ALLOWED_ORIGINS=https://laboratorio-concreto.onrender.com
CSRF_TRUSTED_ORIGINS=https://laboratorio-concreto.onrender.com
MEDIA_ROOT=/var/data/media
BACKUP_ROOT=/var/data/backups
```

## Base de datos

Crear Render PostgreSQL:

- Name: `laboratorio-concreto-db`
- Region: la misma del backend
- Plan: pagado minimo para piloto persistente

Usar el Internal Database URL como `DATABASE_URL` del backend.

## Frontend

Crear un Static Site con:

- Root Directory: `frontend`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`

Variable:

```env
VITE_API_BASE_URL=https://laboratorio-concreto-api.onrender.com
```

Si Render asigna URLs diferentes, actualizar `VITE_API_BASE_URL`, `ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS` y `CSRF_TRUSTED_ORIGINS`.

## Carga de datos piloto

Ejecutar una sola vez:

```bash
python manage.py seed_pilot_data --reset-passwords
```

No agregar este comando al build. Resetearia contrasenas en cada despliegue.

Si se ejecuta desde la PC local:

```powershell
$env:DATABASE_URL="<external database URL de Render>"
cd backend
& ..\.venv\bin\python.exe manage.py seed_pilot_data --reset-passwords
```

Despues de sembrar datos, cambiar credenciales de administrador y entregar usuarios
piloto por rol.

## Verificacion

Backend:

- `GET https://laboratorio-concreto-api.onrender.com/api/health/` devuelve `{"status":"ok"}`.
- `/admin/` carga.
- Login API funciona.

Frontend:

- Login funciona desde la URL publica.
- Expediente carga datos.
- No hay errores CORS.

Media/PDF:

- Generar PDF de hoja de campo.
- Generar PDF de reporte.
- Abrir ambos desde frontend.
- Redeployar backend y confirmar que siguen disponibles.

## Pruebas locales antes de subir

```powershell
cd backend
& ..\.venv\bin\python.exe manage.py test
```

```powershell
cd frontend
npm test
npm run build
```
