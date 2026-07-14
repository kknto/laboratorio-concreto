# Manual de usuario - Laboratorio de Concreto LIMS

Fecha de elaboracion: 1 de julio de 2026  
Sistema: Laboratorio de Concreto LIMS  
Alcance: uso operativo de la aplicacion web, desde el inicio de sesion hasta consulta de expedientes, captura de campo, operacion de cilindros, reportes, inventario, equipos, calidad y respaldos.

Este manual esta escrito para una persona que no conoce el laboratorio ni la aplicacion. No asume experiencia previa en ensayos de concreto. Cuando se use una palabra tecnica, primero se explica en lenguaje simple.

## 1. Que hace esta aplicacion

La aplicacion controla el trabajo de un laboratorio de concreto. Su objetivo es mantener trazabilidad: saber quien capturo cada dato, cuando lo hizo, con que equipo, bajo que solicitud, que muestras se tomaron, que cilindros se ensayaron y que informe se emitio.

En terminos simples, el proceso general es:

1. Se registra un cliente.
2. Se registra una obra del cliente.
3. Se crea una solicitud de servicio para esa obra.
4. El tecnico de campo captura una hoja de campo cuando se toma concreto en obra.
5. Se registran muestras y cilindros.
6. Los cilindros se curan en pileta.
7. Al cumplir edad, se retiran y se ensayan a compresion.
8. Un revisor emite un reporte PDF controlado.
9. Calidad revisa evidencias, equipos, calibraciones, documentos y no conformidades.

![Pantalla principal de expediente](docs/manual/imagenes/02-expediente.png)

## 2. Conceptos basicos antes de usar el sistema

### Cliente

Es la empresa o persona que solicita el servicio del laboratorio.

Ejemplo: `Constructora Caribe Piloto`.

### Obra

Es el proyecto fisico donde se toma o se ensaya concreto.

Ejemplo: `Edificio Administrativo Piloto`.

### Solicitud de servicio

Es el encargo formal del cliente al laboratorio. Agrupa todo lo que se hara para una obra: hoja de campo, muestras, cilindros, ensayos y reportes.

Ejemplo: `PIL-SOL-001`.

### Hoja de campo

Es el registro que llena el tecnico cuando esta en obra. Incluye fecha, ubicacion, concreto recibido, remisiones, horarios, revenimiento, temperatura, equipo usado, especimenes y firmas.

### Muestra

Es una porcion de concreto tomada durante el colado. De una muestra se preparan cilindros o especimenes.

### Cilindro o especimen

Es el cuerpo de concreto que se cura y despues se rompe en la maquina de compresion para conocer su resistencia.

### Pileta

Es el lugar donde se curan los cilindros hasta su fecha de ensayo.

### Retiro de pileta

Es la accion de sacar un cilindro de curado cuando ya esta listo para ensayarse.

### Ruptura o ensayo de compresion

Es la prueba donde se coloca el cilindro en una prensa y se registra la carga maxima. El sistema calcula la resistencia.

### Reporte o informe

Es el PDF controlado que contiene el resultado del ensayo. Una vez emitido, no se debe editar directamente. Si hay error, se cancela y se sustituye con motivo.

### Equipo critico

Es cualquier equipo que puede afectar el resultado: prensa, bascula, termometro, cono de revenimiento, varilla, etc.

### Calibracion

Es la evidencia de que un equipo esta verificado y vigente. Si un equipo esta vencido o bloqueado, el sistema impide usarlo en operaciones criticas.

### No conformidad

Es un problema formal que debe investigarse y corregirse: queja, desviacion, trabajo no conforme o hallazgo de auditoria.

### Bitacora o auditoria

Es el historial automatico de acciones: quien hizo que, cuando y sobre que registro.

## 3. Como entrar al sistema

### 3.1 Direcciones habituales

Si el sistema esta corriendo en la misma computadora:

- Aplicacion web: `http://127.0.0.1:5173`
- Administracion Django: `http://127.0.0.1:8000/admin/`
- API tecnica: `http://127.0.0.1:8000/api/`

Si el sistema esta en otra computadora del laboratorio, el responsable de sistemas debe proporcionar la direccion LAN correspondiente.

### 3.2 Inicio de sesion

1. Abrir la aplicacion web.
2. Escribir usuario.
3. Escribir contrasena.
4. Presionar `Entrar`.

![Inicio de sesion](docs/manual/imagenes/01-login.png)

Credencial inicial de desarrollo, si no fue cambiada:

- Usuario: `admin`
- Contrasena: `admin12345`

Usuarios piloto, si se cargo el piloto operativo:

| Usuario | Rol | Uso principal |
| --- | --- | --- |
| `admin_piloto` | Administrador | Configuracion y contingencia |
| `calidad` | Calidad | Equipos, calibraciones, documentos y no conformidades |
| `jefe_laboratorio` | Jefe de laboratorio | Supervision tecnica |
| `tecnico_campo` | Tecnico de campo | Hojas de campo |
| `tecnico_laboratorio` | Tecnico de laboratorio | Retiro y ruptura |
| `capturista` | Capturista | Clientes, obras, solicitudes y muestras |
| `revisor` | Revisor | Aprobacion y emision |
| `consulta` | Cliente/consulta | Consulta sin escritura |

Contrasena piloto comun, si no fue cambiada: `Piloto2026!`

Importante: las contrasenas de desarrollo y piloto deben cambiarse antes de usar el sistema con datos reales.

### 3.3 Cerrar sesion

En la parte superior derecha aparece un boton con el usuario activo. Presionarlo para cerrar sesion. Si se comparte computadora, siempre cerrar sesion al terminar.

## 4. Como esta organizada la pantalla

La pantalla tiene tres zonas:

1. Menu lateral: contiene los modulos.
2. Barra superior: muestra el modulo activo, boton `Actualizar` y usuario.
3. Area de trabajo: formularios, tablas y botones del modulo.

Los modulos principales son:

- `Expediente`
- `Trabajo de campo`
- `Operacion`
- `Reportes`
- `Inventario`
- `Equipos`
- `Calidad`
- `Base de datos`

El boton `Actualizar` vuelve a cargar la informacion desde el servidor. Usarlo despues de que otro usuario capture o modifique datos.

## 5. Roles y permisos

El sistema permite consultar datos a usuarios autenticados, pero limita las acciones segun rol.

| Rol | Puede hacer |
| --- | --- |
| Administrador | Todo el sistema, configuracion y contingencias |
| Calidad | Equipos, calibraciones, documentos, no conformidades, revision y aprobaciones permitidas |
| Jefe de laboratorio | Supervision tecnica, operacion, equipos, inventario y aprobaciones permitidas |
| Tecnico de campo | Capturar hojas de campo, sincronizar, enviar y firmar residente |
| Tecnico de laboratorio | Retirar cilindros, descartar cilindros y capturar rupturas |
| Capturista | Registrar clientes, obras, solicitudes, muestras, cilindros e inventario operativo |
| Revisor | Revisar, aprobar y emitir reportes |
| Cliente/consulta | Consultar informacion sin escribir |

Si un boton aparece deshabilitado, normalmente significa una de estas cosas:

- El usuario no tiene el rol necesario.
- Falta informacion obligatoria.
- El registro esta en un estado que no permite esa accion.
- No hay conexion.
- El equipo requerido esta bloqueado o sin calibracion vigente.

## 6. Modulo Expediente

El expediente sirve para consultar la historia completa de una solicitud. Es el mejor lugar para responder: "que paso con este servicio?".

![Modulo Expediente](docs/manual/imagenes/02-expediente.png)

### 6.1 Para que sirve

Usar este modulo para ver, en una sola pantalla:

- Solicitud de servicio.
- Hoja de campo relacionada.
- Muestras registradas.
- Cilindros del expediente.
- Ensayos capturados.
- Reportes emitidos o pendientes.

### 6.2 Como consultar un expediente

1. Entrar al modulo `Expediente`.
2. En `Selector de expediente`, elegir la solicitud.
3. Si se desea ver todo, dejar `Todas las muestras de la solicitud`.
4. Si se desea filtrar una muestra, elegirla en el segundo selector.
5. Revisar el panel `Flujo del expediente`.
6. Revisar los cilindros y su estado.
7. Revisar ensayos y reportes.

### 6.3 Estados comunes de cilindros

| Estado | Significado |
| --- | --- |
| En curado | El cilindro sigue en pileta o aun no esta listo |
| En espera de ruptura | Ya se retiro y falta ensayarlo |
| Ensayado | Ya tiene ruptura capturada |
| Descartado | No se usara; debe existir motivo |

### 6.4 Buenas practicas

- Antes de crear un dato nuevo, buscar el expediente para evitar duplicados.
- Si un reporte no aparece, revisar si el ensayo esta pendiente de revision.
- Si una hoja de campo no aparece, confirmar que se haya sincronizado o enviado.

## 7. Modulo Base de datos

Este modulo se usa para capturar datos maestros y registros base: cliente, obra, solicitud y muestra.

![Modulo Base de datos](docs/manual/imagenes/09-base-datos.png)

### 7.1 Orden correcto de captura

No se puede crear todo en cualquier orden. Usar esta secuencia:

1. Cliente.
2. Obra.
3. Solicitud de servicio.
4. Muestra.

La razon es simple: una obra necesita cliente; una solicitud necesita obra; una muestra necesita solicitud.

### 7.2 Crear cliente

1. Ir a `Base de datos`.
2. Buscar el panel `Cliente`.
3. Capturar:
   - Codigo.
   - Nombre.
   - Contacto.
   - Correo.
   - Telefono.
4. Presionar `Registrar cliente`.

Recomendacion de codigo: usar una clave corta y unica. Ejemplo: `CLI-2026-001`.

### 7.3 Crear obra

1. En el panel `Obra`, seleccionar el cliente.
2. Capturar:
   - Codigo.
   - Nombre de obra.
   - Ubicacion.
   - Numero de contrato, si aplica.
3. Presionar `Registrar obra`.

### 7.4 Crear solicitud de servicio

1. En `Solicitud de servicio`, seleccionar la obra.
2. Capturar:
   - Codigo de solicitud.
   - Solicitado por.
   - Descripcion del servicio.
3. Presionar `Registrar solicitud`.

Ejemplo de descripcion: `Muestreo y ensayo de cilindros de concreto a compresion`.

### 7.5 Crear muestra

1. En `Muestra`, seleccionar la solicitud.
2. Si ya existe hoja de campo, seleccionarla. Si no, dejar sin hoja vinculada.
3. Capturar:
   - Codigo de muestra.
   - Fecha de colado.
   - Mezcla o descripcion del concreto.
   - Datos requeridos por el formulario.
4. Presionar `Registrar muestra`.

### 7.6 Registros recientes y auditoria

Abajo aparecen registros recientes y acciones auditadas. Usarlos para confirmar que la captura quedo guardada.

## 8. Modulo Trabajo de campo

Este modulo se usa en obra, normalmente desde una tableta o celular. Permite capturar la hoja de campo y despues enviar, revisar, aprobar y generar PDF.

![Modulo Trabajo de campo](docs/manual/imagenes/03-trabajo-campo.png)

Vista movil:

![Trabajo de campo en movil](docs/manual/imagenes/10-trabajo-campo-movil.png)

### 8.1 Idea general

La hoja de campo registra lo que ocurrio durante el muestreo de concreto:

- Datos de obra.
- Fecha y hora de muestreo.
- Laboratorista.
- Residente.
- Remisiones y camiones.
- Horarios de planta, llegada, descarga y preparacion.
- Revenimientos obtenidos.
- Temperatura del concreto.
- Aire, si aplica.
- Equipo usado.
- Especimenes preparados.
- Metodos, acreditacion y observaciones.
- Firmas.

### 8.2 Pasos de captura

El modulo esta dividido en cuatro pasos:

1. `Obra`
2. `Remisiones`
3. `Equipo`
4. `Cierre`

Use `Siguiente` y `Anterior` para avanzar o regresar.

### 8.3 Paso 1: Obra

Capturar:

- Solicitud / Cliente / Obra.
- Codigo local de la hoja.
- Fecha de muestreo.
- Laboratorista de campo.
- Residente de obra.
- Localizacion.
- Procedencia.
- Elemento.
- Revenimiento especificado.
- f'c en kg/cm2.
- Temperatura ambiente.
- Tipo de concreto.
- Concretera.
- TMA.
- Cemento.

Si no conoce un dato, no inventarlo. Consultar al responsable de obra o al jefe de laboratorio.

### 8.4 Paso 2: Remisiones

Una remision representa una entrega o camion de concreto. Para cada remision capturar:

- Numero de muestra.
- ID de muestra.
- Remision.
- Camion.
- Volumen.
- Ubicacion.
- Horarios.
- Revenimiento 1 y 2.
- Temperatura del concreto.
- Contenido de aire, si aplica.
- Observaciones.
- Especimenes.

Puede agregar varias remisiones en una misma visita. Si se equivoca, puede eliminar una remision antes de enviar la hoja.

### 8.5 Especimenes

Por muestra se permiten de 1 a 6 especimenes. Para cada especimen capturar:

- Numero o secuencia.
- Identificacion.
- Tipo de molde.
- Identificacion del molde.
- Edad de ensayo.
- Fecha programada de ensayo.

La fecha de ensayo normalmente se calcula como:

`fecha de muestreo + edad del especimen`

Si se cambia manualmente la fecha, debe existir motivo.

### 8.6 Paso 3: Equipo

Seleccionar el equipo realmente usado en campo. El sistema revisa si el equipo:

- Existe en catalogo.
- No esta bloqueado.
- Tiene identificacion.
- Tiene calibracion vigente.

Si el equipo esta bloqueado o vencido, no debe usarse para una hoja controlada. Avisar a Calidad o al jefe de laboratorio.

### 8.7 Paso 4: Cierre

Capturar:

- Codigo de formato.
- Revision.
- Fecha de vigencia.
- Metodos aplicables.
- Referencia de acreditacion.
- Observaciones generales.

Despues seleccionar una hoja en la lista de hojas existentes para enviar, revisar, aprobar, generar PDF o crear nueva version.

### 8.8 Estado de captura y modo sin conexion

El panel `Estado de captura` indica si la aplicacion esta en linea y si hay hojas pendientes de sincronizar.

Reglas importantes:

- La captura puede guardarse localmente cuando no hay conexion.
- Sin conexion no se debe firmar, revisar ni aprobar.
- Al recuperar conexion, presionar `Sincronizar cola`.
- La sincronizacion usa UUID local para evitar duplicados.
- Si otro usuario modifico la misma hoja, el sistema puede reportar conflicto. No forzar captura; revisar con el responsable.

### 8.9 Flujo de estados de la hoja

La hoja pasa por estos estados:

1. `Borrador`
2. `Enviada`
3. `Revisada`
4. `Aprobada`

Acciones:

- `Enviar y firmar`: la usa quien captura cuando la hoja esta lista.
- `Revisar y firmar`: la usa Calidad, jefe de laboratorio o revisor.
- `Aprobar, firmar y emitir`: aprueba la hoja, bloquea cambios y genera registros operativos.
- `Devolver`: regresa la hoja a borrador con motivo obligatorio.
- `Generar PDF`: crea o actualiza el PDF.
- `Abrir PDF`: abre el archivo generado.
- `Crear nueva version`: permite corregir una hoja aprobada sin modificar la original.

### 8.10 Firma del residente

La firma del residente se captura en pantalla tactil. Debe registrarse:

- Nombre del residente.
- Firma.
- Dispositivo.
- Tecnico interno como testigo.

No capturar la firma del residente si la persona no esta presente o no acepta el contenido.

### 8.11 Firma electronica interna

Para enviar, revisar o aprobar, el sistema puede pedir reautenticacion. Esto significa volver a escribir contrasena para confirmar identidad.

Nunca firmar con el usuario de otra persona.

### 8.12 PDF de hoja de campo

Mientras la hoja no esta aprobada, el PDF muestra marca de borrador. Cuando se aprueba, el PDF queda como documento controlado.

El PDF puede tener varias paginas si existen muchas remisiones.

### 8.13 Errores comunes en Trabajo de campo

| Mensaje o situacion | Que significa | Que hacer |
| --- | --- | --- |
| Equipo sin calibracion vigente | El equipo no esta cubierto para la fecha de muestreo | Avisar a Calidad; registrar calibracion vigente o usar equipo valido |
| Equipo bloqueado | Calidad no lo ha liberado | No usarlo hasta desbloqueo formal |
| Conflicto de version | Otro usuario modifico la hoja | Actualizar y comparar antes de volver a guardar |
| Sin conexion | No hay comunicacion con servidor | Seguir capturando borrador si aplica; sincronizar al volver |
| Boton de aprobar deshabilitado | Falta rol, estado o conexion | Revisar usuario, estado de hoja y conexion |

## 9. Modulo Operacion

Este modulo se usa para el trabajo de laboratorio con cilindros: retiro de pileta, alta masiva y ruptura.

![Modulo Operacion](docs/manual/imagenes/04-operacion.png)

### 9.1 Retiro diario de pileta

Usar cuando un cilindro ya cumplio su fecha de ensayo.

1. Entrar a `Operacion`.
2. Revisar `Retiro diario de pileta`.
3. Localizar el cilindro.
4. Presionar `Retirar`.
5. El cilindro pasa a `En espera de ruptura`.

### 9.2 Descartar cilindro

Usar solo cuando el cilindro no se puede ensayar.

1. Localizar el cilindro.
2. Escribir motivo de descarte.
3. Presionar el boton de descarte.

Ejemplos de motivo:

- `Cilindro danado durante traslado`.
- `Identificacion ilegible`.
- `Especimen fuera de tolerancia dimensional`.

No descartar sin motivo claro.

### 9.3 Alta masiva de cilindros

Usar cuando se necesitan crear varios cilindros para una muestra.

Capturar:

- Muestra.
- Cantidad.
- Numero inicial.
- Edad objetivo.
- Ubicacion en pileta.
- Dimensiones.

Presionar `Crear cilindros`.

### 9.4 Captura de ruptura

Usar cuando el cilindro ya fue ensayado en prensa.

1. Elegir el cilindro pendiente.
2. Seleccionar equipo de compresion.
3. Capturar carga maxima.
4. Capturar tipo de fractura.
5. Presionar `Registrar ruptura`.

El sistema calcula la resistencia y marca el cilindro como ensayado.

### 9.5 Reglas importantes

- No capturar ruptura si el equipo no corresponde al ensayo.
- No usar equipo vencido o bloqueado.
- Verificar que el cilindro seleccionado sea el correcto.
- Confirmar unidades antes de guardar.

## 10. Modulo Reportes

Este modulo controla informes PDF de ensayos.

![Modulo Reportes](docs/manual/imagenes/05-reportes.png)

### 10.1 Resumen de reportes

El panel superior muestra conteos por estado:

- Pendientes.
- Emitidos.
- Cancelados.
- Filtrados.

### 10.2 Filtrar reportes

Puede filtrar por:

- Texto libre: folio, cliente, obra o cilindro.
- Estado: borrador, emitido o cancelado.
- Solicitud.

Use `Limpiar filtros` para regresar a la vista completa.

### 10.3 Emitir reporte

1. Ir a `Reportes`.
2. Buscar `Ensayos pendientes de revision`.
3. Confirmar que el ensayo corresponde al expediente correcto.
4. Presionar `Aprobar y emitir`.
5. Abrir el PDF generado.

### 10.4 Abrir PDF

En `Informes controlados`, presionar `Abrir PDF`.

### 10.5 Cancelar y sustituir

Un reporte emitido no debe editarse directamente.

Si hay correccion:

1. Escribir motivo de sustitucion.
2. Presionar `Cancelar y sustituir`.
3. El sistema conserva trazabilidad del reporte anterior.

Motivos aceptables:

- Correccion de datos de cliente.
- Error en identificacion de muestra.
- Ajuste autorizado por revision tecnica.

No usar sustitucion para ocultar errores. El motivo debe ser claro.

## 11. Modulo Inventario

Este modulo controla existencias de insumos.

![Modulo Inventario](docs/manual/imagenes/06-inventario.png)

### 11.1 Alta de item

Usar para registrar un insumo nuevo.

Capturar:

- Codigo.
- Nombre.
- Categoria.
- Unidad.
- Existencia minima.
- Proveedor.
- Lote, si aplica.

Presionar `Registrar item`.

### 11.2 Movimiento de inventario

Todo cambio de existencia se registra como movimiento.

Tipos:

- `Entrada`: aumenta existencia.
- `Salida`: disminuye existencia.
- `Ajuste`: corrige existencia con motivo.

Pasos:

1. Seleccionar item.
2. Seleccionar tipo de movimiento.
3. Capturar cantidad.
4. Escribir motivo.
5. Presionar `Registrar movimiento`.

### 11.3 Reglas importantes

- No registrar salidas mayores a la existencia disponible.
- No usar ajustes como sustituto de entradas o salidas normales.
- Escribir motivos claros: `Compra`, `Uso en campo`, `Correccion por conteo fisico`.

## 12. Modulo Equipos

Este modulo controla equipos y calibraciones.

![Modulo Equipos](docs/manual/imagenes/07-equipos.png)

### 12.1 Alta de equipo

Capturar:

- Codigo.
- Nombre.
- Tipo de equipo.
- Serie.
- Ubicacion.
- Si esta bloqueado o no.

Presionar `Registrar equipo`.

Tipos comunes:

- Maquina de compresion.
- Bascula.
- Termometro.
- Placa de revenimiento.
- Cono de revenimiento.
- Varilla.
- Equipo de contenido de aire.

### 12.2 Bloqueo de equipo

Un equipo bloqueado no debe usarse operativamente. Bloquear cuando:

- No tiene identificacion completa.
- No tiene calibracion.
- Esta danado.
- Esta fuera de servicio.
- Calidad aun no lo libera.

### 12.3 Registrar calibracion

1. En `Certificado de calibracion`, seleccionar equipo.
2. Capturar:
   - Codigo de calibracion.
   - Proveedor.
   - Numero de certificado.
   - Fecha inicial.
   - Fecha final.
3. Presionar `Registrar calibracion`.

### 12.4 Verificar estado metrologico

En `Equipos criticos`, revisar si cada equipo tiene calibracion vigente. Si aparece vencido o bloqueado, no usarlo en campo ni en laboratorio.

## 13. Modulo Calidad

Este modulo concentra indicadores, auditoria, no conformidades y documentos controlados.

![Modulo Calidad](docs/manual/imagenes/08-calidad.png)

### 13.1 Control de calidad

Muestra indicadores como:

- Reportes emitidos.
- Equipos sin calibracion vigente.
- Inventario bajo minimo.
- No conformidades abiertas.

Usarlo como tablero diario de riesgos.

### 13.2 Paquete de auditoria

Resume evidencias importantes:

- Reportes emitidos.
- Equipos sin calibracion vigente.
- Inventario bajo minimo.
- No conformidades.
- Documentos aprobados.
- Auditoria reciente.

### 13.3 Alta de no conformidad

Capturar:

- Codigo.
- Fuente.
- Descripcion.
- Estado.
- Causa raiz.
- Accion correctiva.
- Fecha compromiso.

Presionar `Registrar no conformidad`.

### 13.4 Seguimiento de no conformidad

1. Buscar la no conformidad.
2. Presionar `Editar`.
3. Actualizar causa raiz, accion correctiva, fecha compromiso o estado.
4. Guardar.

### 13.5 Cierre de no conformidad

Antes de cerrar debe existir accion correctiva.

1. Revisar que la accion correctiva sea suficiente.
2. Presionar `Cerrar`.
3. Confirmar que aparezca cerrada.

### 13.6 Documento controlado

Usar para registrar documentos del sistema de gestion:

- Procedimientos.
- Formatos.
- Metodos de ensayo.
- Politicas.

Capturar:

- Codigo.
- Titulo.
- Tipo.
- Revision.
- Fecha vigente.
- Estado.
- Requisitos asociados.

Presionar `Registrar documento`.

### 13.7 Aprobar documento

Cuando el documento este revisado:

1. Buscarlo en `Documentos controlados`.
2. Presionar `Aprobar`.
3. Confirmar que el estado quede activo o aprobado segun corresponda.

## 14. Administracion Django

La administracion Django es una pantalla tecnica para administradores. Se usa para configuracion avanzada o correcciones controladas.

Entrada habitual:

`http://127.0.0.1:8000/admin/`

Usarla con cuidado. Cambios hechos en Admin tambien deben respetar trazabilidad y reglas internas del laboratorio.

No se recomienda que usuarios operativos trabajen normalmente desde Admin si la funcion existe en la aplicacion web.

## 15. Respaldo y restauracion

Esta seccion normalmente la ejecuta el administrador o responsable de sistemas.

### 15.1 Crear respaldo

Desde la raiz del proyecto:

```powershell
.\.venv\bin\python.exe backend\manage.py create_backup
```

El respaldo se guarda en `backend/backups/` e incluye base SQLite y archivos `media`.

### 15.2 Restaurar respaldo

Detener primero el servidor Django. Luego:

```powershell
.\.venv\bin\python.exe backend\manage.py restore_backup C:\ruta\respaldo.zip --confirm
```

Despues de restaurar:

```powershell
.\.venv\bin\python.exe backend\manage.py check
.\.venv\bin\python.exe backend\manage.py test lab
```

### 15.3 Reglas de respaldo

- Crear respaldo antes de cambios grandes.
- Guardar copia externa.
- Probar restauracion periodicamente.
- No restaurar un respaldo sin confirmar que pertenece al laboratorio correcto.

## 16. Rutina diaria recomendada

### Inicio del dia

1. Iniciar sesion.
2. Presionar `Actualizar`.
3. Revisar alertas EMA.
4. Revisar equipos sin calibracion vigente.
5. Revisar cilindros a retirar.
6. Revisar ensayos pendientes.
7. Revisar inventario bajo minimo.

### Durante el dia

1. Capturar trabajo de campo lo antes posible.
2. Sincronizar capturas pendientes.
3. Registrar retiros de pileta.
4. Registrar rupturas.
5. Emitir reportes solo despues de revision.
6. Documentar cualquier desviacion.

### Cierre del dia

1. Revisar `Auditoria reciente`.
2. Confirmar que no haya hojas pendientes de sincronizar.
3. Confirmar que los reportes del dia esten emitidos o justificados.
4. Crear respaldo si hubo operacion importante.
5. Cerrar sesion.

## 17. Que hacer si algo no funciona

| Problema | Posible causa | Accion |
| --- | --- | --- |
| No puedo entrar | Usuario o contrasena incorrectos | Verificar credenciales con administrador |
| La pantalla no carga datos | Backend apagado o sin conexion | Confirmar servidor y presionar `Actualizar` |
| Boton deshabilitado | Falta permiso, dato o estado correcto | Revisar rol y campos obligatorios |
| Error 403 | No tiene permiso | Pedir cambio de rol o que lo ejecute quien corresponda |
| Error 401 | Sesion no valida | Cerrar sesion y entrar de nuevo |
| No aparece un cliente/obra/solicitud | No se guardo o no se actualizo pantalla | Presionar `Actualizar`; buscar en Base de datos |
| No puedo emitir reporte | No hay ensayo pendiente o falta rol | Revisar Operacion y usuario |
| No puedo usar equipo | Equipo bloqueado o sin calibracion | Revisar Equipos y Calidad |
| PDF no abre | Archivo no generado o servidor no disponible | Generar PDF de nuevo y revisar servidor |
| Captura offline no sincroniza | Sin conexion o conflicto de version | Recuperar conexion, actualizar y resolver conflicto |

## 18. Reglas de uso responsable

- No compartir usuarios ni contrasenas.
- No capturar datos inventados.
- No modificar datos para "cuadrar" resultados.
- No usar equipos vencidos o bloqueados.
- No emitir reportes sin revision.
- No cancelar reportes sin motivo.
- No cerrar no conformidades sin accion correctiva.
- No operar con datos reales si el formato digital aun no fue liberado formalmente por Calidad.

## 19. Glosario rapido

| Termino | Explicacion sencilla |
| --- | --- |
| LIMS | Sistema para administrar informacion del laboratorio |
| Trazabilidad | Capacidad de saber origen, cambios y responsables de un dato |
| Solicitud | Encargo del cliente al laboratorio |
| Hoja de campo | Registro de lo ocurrido en obra |
| Remision | Documento o referencia de entrega de concreto |
| Muestra | Concreto tomado para fabricar especimenes |
| Cilindro | Especimen de concreto para ensayo |
| Pileta | Lugar de curado |
| Ruptura | Ensayo de compresion |
| f'c | Resistencia especificada del concreto |
| Revenimiento | Medida de consistencia del concreto fresco |
| TMA | Tamano maximo de agregado |
| Calibracion | Evidencia de que un equipo mide correctamente dentro de vigencia |
| No conformidad | Incumplimiento que requiere investigacion y correccion |
| PDF controlado | Documento formal emitido por el sistema |
| Hash | Huella digital que ayuda a detectar cambios |

## 20. Flujo completo de ejemplo

Este ejemplo usa datos piloto para entender el sistema:

1. Entrar como `capturista`.
2. Ir a `Base de datos`.
3. Confirmar que existe cliente `PIL-CLI-001`.
4. Confirmar que existe obra `PIL-OBR-001`.
5. Confirmar solicitud `PIL-SOL-001`.
6. Ir a `Expediente`.
7. Seleccionar `PIL-SOL-001`.
8. Revisar hoja de campo `PIL-HC-001`.
9. Ir a `Operacion`.
10. Revisar cilindros a retirar y pendientes de ruptura.
11. Entrar como `tecnico_laboratorio`.
12. Retirar o ensayar el cilindro correspondiente.
13. Entrar como `revisor`.
14. Ir a `Reportes`.
15. Emitir el reporte pendiente.
16. Abrir PDF.
17. Entrar como `calidad`.
18. Ir a `Calidad`.
19. Revisar paquete de auditoria, equipos, no conformidades y documentos.
20. Entrar como `consulta`.
21. Confirmar que puede consultar, pero no escribir.

## 21. Checklist de aprendizaje para nuevo usuario

Antes de operar solo, el usuario debe poder hacer lo siguiente:

- Entrar y cerrar sesion.
- Explicar que es cliente, obra, solicitud, muestra y cilindro.
- Buscar un expediente.
- Interpretar el estado de un cilindro.
- Saber cuando usar `Base de datos`.
- Capturar una hoja de campo de prueba.
- Explicar que no se firma sin conexion.
- Retirar un cilindro de prueba.
- Capturar una ruptura de prueba.
- Abrir un reporte PDF.
- Identificar un equipo vencido o bloqueado.
- Registrar una no conformidad de prueba.
- Consultar auditoria reciente.
- Saber a quien avisar si aparece un error.

## 22. Notas finales

Este sistema ayuda a controlar informacion, pero no reemplaza el criterio tecnico ni los procedimientos aprobados del laboratorio. Las normas, metodos y documentos oficiales deben mantenerse vigentes y aprobados por Calidad. Antes de sustituir formatos acreditados o usar el sistema como evidencia formal, Calidad debe liberar la revision documental correspondiente.
