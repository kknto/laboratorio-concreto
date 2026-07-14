# Laboratorio de Concreto LIMS

Aplicacion modular para operacion y trazabilidad de un laboratorio de concreto. La primera version cubre cilindros a compresion, pileta, reportes, inventario, equipos, calibraciones, documentos, calidad ligera y bitacora auditable.

## Modulos implementados

- Nucleo auditable: roles, trazabilidad automatica y bitacora inmutable desde API/admin.
- Clientes, obras, solicitudes, hojas de campo, muestras y cilindros.
- Pileta: cilindros por estado, edad de ensayo y retiro.
- Ensayo de compresion: calculo MPa y bloqueo por calibracion vencida.
- Reportes: flujo borrador, aprobacion del ensayo, emision PDF y cancelacion con motivo.
- Inventario: entradas, salidas, ajustes y minimos.
- Equipos/calibraciones: vigencias y bloqueo operativo.
- Calidad: no conformidades, quejas, trabajo no conforme y acciones.
- Matriz EMA/ISO 17025 como catalogo versionado de requisitos.

## Arranque local rapido

Backend:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_initial_data
python manage.py runserver 127.0.0.1:8000
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

URLs:

- Aplicacion: http://127.0.0.1:5173
- API: http://127.0.0.1:8000/api/
- Admin: http://127.0.0.1:8000/admin/

Usuario demo: `admin` / `admin12345`.

## Piloto por roles

Para cargar usuarios separados por funcion y un expediente de validacion realista:

```powershell
.\.venv\bin\python.exe backend\manage.py create_backup
.\.venv\bin\python.exe backend\manage.py seed_pilot_data --reset-passwords
```

El comando es idempotente y crea datos con prefijo `PIL-`. El guion completo, usuarios, criterios de aceptacion y procedimiento de respaldo estan en [PILOTO_OPERATIVO.md](PILOTO_OPERATIVO.md).

La aplicacion web exige inicio de sesion antes de cargar datos operativos. El login usa token interno de DRF: la pantalla envia usuario/contrasena una sola vez a `POST /api/auth/login/`, recibe un token temporal en memoria y lo usa en las llamadas siguientes. `POST /api/auth/logout/` invalida el token. La API requiere autenticacion para lectura y escritura; sin credenciales, los endpoints devuelven `401/403`. Las acciones criticas usan roles Django:

- `Administrador`: acceso completo.
- `Calidad`: gestion documental, calibraciones, no conformidades y aprobaciones.
- `Jefe de laboratorio`: operacion tecnica, equipos, inventario y aprobaciones.
- `Tecnico de campo`: hojas de campo, muestras y alta operativa.
- `Tecnico de laboratorio`: retiro de pileta, descarte y captura de rupturas.
- `Capturista`: datos maestros, solicitudes, muestras e inventario.
- `Revisor`: revision/aprobacion y emision controlada.
- `Cliente/consulta`: lectura autenticada.

Las capturas avanzadas y catalogos completos siguen disponibles en Admin Django segun permisos de usuario.

La interfaz muestra el usuario y rol principal en la barra superior. Los botones de captura, aprobacion, movimientos, calibraciones y gestion documental se deshabilitan cuando el rol no tiene permiso; la consulta permanece disponible para usuarios autenticados.

## Arranque con Docker Compose

```powershell
copy .env.example .env
docker compose up --build
```

El backend usa PostgreSQL en Docker. En desarrollo local sin `DATABASE_URL`, usa SQLite para simplificar pruebas.

## Verificacion

```powershell
cd backend
python manage.py test
```

```powershell
cd frontend
npm run build
```

## Respaldos locales

El sistema incluye un comando para generar un ZIP auditable con la base SQLite y la carpeta `media/`:

```powershell
cd backend
python manage.py create_backup
```

El archivo se guarda en `backend/backups/` con nombre `concrete-lims-backup-YYYYMMDD-HHMMSS.zip`.

Contenido del ZIP:

- `manifest.json`: metadatos del respaldo.
- `database/db.sqlite3`: base de datos local.
- `media/...`: reportes PDF, documentos y evidencias cargadas.

Tambien se puede especificar salida:

```powershell
python manage.py create_backup --output-dir C:\RespaldosLIMS --filename respaldo-lab.zip
```

Restauracion controlada:

```powershell
cd backend
python manage.py restore_backup C:\RespaldosLIMS\respaldo-lab.zip --confirm
```

Antes de restaurar:

- Detener el servidor Django.
- Confirmar que el ZIP corresponde al laboratorio correcto.
- Guardar copia externa del respaldo.

El comando valida `manifest.json`, formato `concrete-lims-backup-v1` y base en `database/`. Antes de reemplazar datos, genera automaticamente un respaldo previo en `backend/backups/` con prefijo `pre-restore-`.

## Flujo operativo de cilindros

Desde la interfaz:

- Iniciar sesion con un usuario Django.
- En `Expediente`, consultar una solicitud/muestra completa con hoja de campo, cilindros, ensayos y reportes relacionados.
- En `Base de datos`, registrar cliente, obra, solicitud, hoja de campo y muestra sin entrar al Admin Django.
- Usar `Alta masiva de cilindros` para registrar especimenes consecutivos.
- Usar `Retiro diario de pileta` para retirar cilindros vencidos o descartarlos con motivo obligatorio.

Endpoints principales:

- `POST /api/clients/`: alta de cliente.
- `POST /api/projects/`: alta de obra asociada a cliente.
- `POST /api/service-requests/`: alta de solicitud de servicio.
- `POST /api/field-sheets/`: captura de hoja de campo.
- `POST /api/field-sheets/sync/`: alta/actualizacion idempotente por `local_uuid`, incluyendo muestras, especimenes, equipos y firmas.
- `POST /api/field-sheets/{id}/submit/`: envia el borrador a revision y asigna folio.
- `POST /api/field-sheets/{id}/review/`: registra la revision tecnica.
- `POST /api/field-sheets/{id}/return/`: devuelve a captura con motivo obligatorio.
- `POST /api/field-sheets/{id}/approve/`: aprueba, bloquea, genera muestras/cilindros operativos, hash y PDF.
- `GET /api/field-sheets/{id}/pdf/`: genera o actualiza el PDF controlado.
- `POST /api/samples/`: recepcion/registro de muestra.
- `GET /api/cylinders/due-for-withdrawal/`: cilindros vencidos para retirar de pileta.
- `GET /api/cylinders/`: listado completo para expediente operativo.
- `GET /api/compression-tests/`: listado completo de ensayos para expediente operativo.
- `POST /api/cylinders/batch-create/`: alta masiva de cilindros para una muestra.
- `POST /api/cylinders/{id}/withdraw/`: retiro de pileta y paso a espera de ruptura.
- `POST /api/cylinders/{id}/discard/`: descarte con motivo obligatorio.
- `GET /api/cylinders/awaiting-test/`: cilindros retirados pendientes de ruptura.
- `POST /api/compression-tests/record/`: captura de ruptura, calculo MPa y cambio del cilindro a ensayado.
- `GET /api/compression-tests/pending-review/`: ensayos pendientes de revision tecnica.
- `POST /api/reports/create-and-issue/`: aprueba el ensayo, crea/reutiliza reporte, genera PDF y emite el informe.
- `POST /api/reports/{id}/cancel-and-replace/`: cancela un informe emitido con motivo obligatorio y emite una sustitucion enlazada.

El modulo `Reportes` incluye filtros por busqueda libre, estado y solicitud de servicio; tambien muestra contadores de pendientes, emitidos, cancelados y resultados filtrados.

El modulo `Trabajo de campo` conserva automaticamente el borrador en el navegador. Si no hay red, coloca la hoja en una cola local; al recuperar conexion la sincroniza por UUID sin duplicarla. El service worker conserva la interfaz ya visitada, pero el inicio de sesion y la primera carga de catalogos requieren conexion con el servidor.

La captura de campo incluye datos de obra, condiciones ambientales, remisiones, camiones, volumen, horarios, dos revenimientos obtenidos, temperatura del concreto, contenido de aire, equipo individual, moldes, hasta seis especimenes, edades y fechas de ensayo. Los borradores se almacenan en IndexedDB; las firmas sólo se registran en línea. La sincronización rechaza versiones obsoletas con HTTP 409 y una hoja aprobada sólo puede corregirse creando una nueva versión enlazada.

El PDF digital se genera en formato apaisado: tabla de hasta ocho muestras por página, páginas adicionales con encabezado repetido y una página de equipos, programación, métodos, acreditación, observaciones y firmas. Mientras la hoja no esté aprobada muestra `BORRADOR - DOCUMENTO NO CONTROLADO`.

La interfaz móvil utiliza un asistente de cuatro pasos: obra, remisiones, equipo y cierre. Las firmas internas y devoluciones usan diálogos controlados en lugar de ventanas del navegador. El comando `python manage.py seed_field_equipment` crea el catálogo base de 15 equipos de campo; estos registros quedan bloqueados hasta que Calidad capture su identificación y control metrológico real.

Ejemplo de alta masiva:

```json
{
  "sample": 1,
  "count": 3,
  "start_number": 3,
  "target_age_days": 28,
  "pool_location_prefix": "Pileta A",
  "pool_start_position": 3,
  "diameter_mm": "150.00",
  "height_mm": "300.00"
}
```

Ejemplo de descarte:

```json
{
  "reason": "Especimen danado durante traslado"
}
```

Ejemplo de ruptura:

```json
{
  "cylinder": 2,
  "equipment": 1,
  "max_load_kn": "610.00",
  "fracture_type": "Tipo 2"
}
```

Ejemplo de aprobacion y emision:

```json
{
  "compression_test": 2
}
```

Ejemplo de sustitucion:

```json
{
  "reason": "Correccion de datos de cliente"
}
```

## Flujo operativo de inventario

Desde la interfaz:

- Iniciar sesion con un usuario Django.
- Registrar items/insumos con codigo, categoria, unidad, minimo, proveedor y lote.
- Seleccionar item, tipo de movimiento, cantidad y motivo.
- Registrar entradas, salidas o ajustes.
- Las salidas que exceden existencia disponible se rechazan.

Endpoint principal:

- `POST /api/inventory/`: registra item/insumo de inventario. La existencia inicial queda en cero para obligar entrada auditada.
- `POST /api/inventory-movements/`: registra entrada, salida o ajuste y actualiza existencia.

Ejemplo:

```json
{
  "code": "MOV-202606160001",
  "item": 1,
  "movement_type": "out",
  "quantity": "2.00",
  "reason": "Uso en campo"
}
```

## Flujo de equipos y calibraciones

Desde la interfaz:

- Entrar a `Equipos`.
- Registrar equipo critico con codigo, tipo, serie, ubicacion y bloqueo operativo si aplica.
- Registrar certificado de calibracion asociado al equipo, proveedor, numero de certificado y vigencia.
- Verificar el estado metrologico en la tabla de equipos; un equipo sin calibracion vigente aparece como `vencida`.

Endpoints principales:

- `POST /api/equipment/`: alta de equipo.
- `POST /api/calibrations/`: alta de certificado de calibracion.
- `GET /api/equipment/`: listado con indicador `calibration_valid_today`.
- `GET /api/calibrations/`: listado de certificados registrados.

## Flujo de calidad

Desde la interfaz:

- Entrar a `Calidad`.
- Registrar no conformidades con codigo, fuente, descripcion, causa raiz, accion correctiva, fecha compromiso y estado.
- Revisar el seguimiento de no conformidades abiertas/cerradas.
- Editar seguimiento de no conformidades abiertas: causa raiz, accion correctiva, fecha compromiso y estado.
- Cerrar no conformidades con fecha automatica de cierre; requiere accion correctiva capturada.
- Registrar documentos controlados con tipo, revision, vigencia y requisitos ISO/EMA asociados.
- Aprobar documentos desde la lista de documentos controlados.
- Consultar paquete de auditoria con reportes emitidos, equipos sin calibracion vigente, inventario bajo minimo, no conformidades abiertas, documentos aprobados y bitacora reciente.
- Consultar auditoria reciente y alertas de calidad, inventario y metrologia.

Endpoints principales:

- `POST /api/nonconformities/`: alta de no conformidad.
- `PATCH /api/nonconformities/{id}/`: actualizacion de seguimiento.
- `POST /api/nonconformities/{id}/close/`: cierre controlado de no conformidad.
- `GET /api/nonconformities/`: listado de seguimiento.
- `POST /api/documents/`: alta de documento controlado.
- `POST /api/documents/{id}/approve/`: aprobacion controlada de documento.
- `GET /api/requirements/`: catalogo versionado de requisitos ISO/EMA.
- `GET /api/audit-package/`: paquete consolidado de evidencias para auditoria.

## Notas de cumplimiento

Los documentos normativos EMA/NMX deben validarse formalmente antes de usar el sistema como evidencia en una auditoria real. El sistema ya separa el catalogo de requisitos del codigo para poder versionar criterios, evidencias y procedimientos sin redeploy.
