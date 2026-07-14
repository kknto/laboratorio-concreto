# Piloto operativo del LIMS

## Objetivo

Validar el proceso completo con separacion de funciones, trazabilidad y evidencias antes de usar datos reales.

## Preparacion

Desde la raiz del proyecto:

```powershell
.\.venv\bin\python.exe backend\manage.py create_backup
.\.venv\bin\python.exe backend\manage.py seed_pilot_data --reset-passwords
```

El comando es idempotente: puede ejecutarse nuevamente sin duplicar el expediente piloto.

## Usuarios piloto

Contrasena temporal comun: `Piloto2026!`

| Usuario | Rol | Actividad principal |
| --- | --- | --- |
| `admin_piloto` | Administrador | Configuracion y contingencias |
| `calidad` | Calidad | Equipos, calibraciones, documentos y no conformidades |
| `jefe_laboratorio` | Jefe de laboratorio | Supervision tecnica |
| `tecnico_campo` | Tecnico de campo | Hoja de campo y muestra |
| `tecnico_laboratorio` | Tecnico de laboratorio | Retiro y ruptura |
| `capturista` | Capturista | Clientes, obras, solicitudes y cilindros |
| `revisor` | Revisor | Aprobacion y emision |
| `consulta` | Cliente/consulta | Consulta sin escritura |

Las contrasenas deben cambiarse antes de una operacion real. No reutilizar la contrasena piloto fuera de este ambiente.

## Expediente preparado

- Cliente: `PIL-CLI-001`
- Obra: `PIL-OBR-001`
- Solicitud: `PIL-SOL-001`
- Hoja de campo: `PIL-HC-001`
- Muestra: `PIL-MUE-001`
- Equipo: `PIL-EQ-COMP-001`
- Calibracion: `PIL-CAL-001`
- Inventario: `PIL-INV-001`
- No conformidad: `PIL-NC-001`
- Documento: `PIL-DOC-001`

El expediente incluye un cilindro en pileta, uno pendiente de ruptura y un ensayo pendiente de revision.

## Guion de validacion

1. Entrar como `capturista`.
2. En `Base de datos`, comprobar cliente, obra, solicitud, hoja y muestra.
3. En `Operacion`, comprobar los cilindros del expediente.
4. Entrar como `tecnico_laboratorio`.
5. Retirar el cilindro disponible o registrar la ruptura del cilindro pendiente.
6. Entrar como `revisor`.
7. Emitir el reporte del ensayo pendiente y abrir el PDF.
8. Entrar como `calidad`.
9. Revisar calibracion, no conformidad, documento y paquete de auditoria.
10. Entrar como `consulta`.
11. Confirmar que puede consultar y que las acciones de escritura estan bloqueadas.
12. Revisar `Auditoria reciente` para confirmar usuario, accion, objeto y fecha.

## Criterios de aceptacion

- Cada rol puede ejecutar solamente sus actividades autorizadas.
- La muestra conserva su relacion con solicitud y hoja de campo.
- El retiro cambia el cilindro a espera de ruptura.
- La ruptura calcula la resistencia y bloquea equipos sin calibracion vigente.
- El revisor emite un PDF con folio y trazabilidad metrologica.
- Un reporte emitido no se modifica directamente; se cancela y sustituye con motivo.
- Las acciones criticas aparecen en la bitacora con el usuario responsable.
- Un usuario de consulta recibe `403` al intentar escribir.

## Respaldo y restauracion

Crear respaldo:

```powershell
.\.venv\bin\python.exe backend\manage.py create_backup
```

Restaurar con el servidor Django detenido:

```powershell
.\.venv\bin\python.exe backend\manage.py restore_backup C:\ruta\respaldo.zip --confirm
```

Después de restaurar, ejecutar:

```powershell
.\.venv\bin\python.exe backend\manage.py check
.\.venv\bin\python.exe backend\manage.py test lab
```
