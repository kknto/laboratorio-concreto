# Aceptación operativa — Trabajo de campo

Esta lista debe ejecutarse en una tableta o celular conectado al servidor piloto. Registrar fecha, dispositivo, navegador, usuario y resultado de cada caso.

## Preparación

- Confirmar respaldo reciente.
- Confirmar que las migraciones están aplicadas.
- Ejecutar `python manage.py seed_field_equipment`.
- En Equipos, registrar serie/identificación y calibración de cada equipo real.
- Desbloquear únicamente equipos liberados por Calidad.
- Confirmar que Trabajo de campo muestra el contador esperado de equipos liberados.

## Captura

- Crear una hoja con todos los campos generales.
- Agregar al menos dos remisiones.
- Capturar horarios, propiedades y observaciones diferentes por remisión.
- Agregar de uno a seis especímenes.
- Eliminar un espécimen intermedio y comprobar renumeración.
- Eliminar una remisión y comprobar renumeración.
- Cambiar una fecha de ensaye y verificar que exige motivo.

## Sin conexión

- Guardar un borrador en línea.
- Activar modo avión.
- Modificar la captura y confirmar autoguardado.
- Verificar que no sea posible firmar, enviar, revisar ni aprobar.
- Recuperar conexión y sincronizar.
- Confirmar que el UUID no genera duplicados.
- Provocar una edición concurrente y confirmar respuesta de conflicto sin sobrescritura.

## Firmas y flujo

- Registrar firma táctil del residente.
- Enviar con usuario Técnico de campo y reautenticación.
- Intentar revisar con Técnico de campo y confirmar rechazo.
- Revisar con Calidad/Jefe de laboratorio.
- Devolver con motivo y verificar bitácora.
- Reenviar, revisar y aprobar con Revisor/Autorizador.
- Confirmar que la hoja aprobada no sea editable.
- Crear una nueva versión y comprobar enlace con la anterior.

## PDF

- Generar PDF de borrador y verificar marca `BORRADOR - DOCUMENTO NO CONTROLADO`.
- Confirmar que no muestra estados internos de bitácora o recolección.
- Confirmar código, revisión, versión y páginas.
- Comparar todos los campos contra `Hoja_Campo.pdf`.
- Crear nueve remisiones y confirmar páginas adicionales.
- Confirmar métodos, acreditación, observaciones y cuatro bloques de firma.

## Criterio de cierre

La prueba se considera aceptada cuando no quedan defectos críticos, la comparación campo por campo es satisfactoria y Calidad libera formalmente la revisión digital y su fecha de vigencia.
