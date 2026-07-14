# Prueba automatizada de peor escenario

Fecha de ejecución: 19 de junio de 2026.

## Alcance ejecutado

- Reintentos offline duplicados mediante UUID.
- Conflictos de versión y protección contra sobrescritura.
- Corrupción del almacenamiento offline.
- IndexedDB no disponible o bloqueado.
- Nueve remisiones con seis especímenes cada una.
- PDF de varias páginas.
- Séptimo espécimen inválido.
- Equipo vencido, bloqueado o sin identificación.
- Separación de permisos por rol.
- Reautenticación de firmas internas.
- Firma del residente con testigo.
- Aprobación repetida.
- Fallo de escritura del PDF por disco lleno.
- Inmutabilidad y nuevas versiones.
- Historial de versiones.
- Muestreo cerca de medianoche en la zona horaria de Cancún.
- Catálogo de equipos incompleto.

## Defectos encontrados y corregidos

1. Un muestreo a las 23:30 podía desplazar la fecha de ensayo un día al recargar datos almacenados en UTC. El cálculo ahora parte de la fecha local de Cancún.
2. Si el navegador exponía `indexedDB` pero lo bloqueaba, la captura podía fallar antes de usar el respaldo. Ahora cae de forma segura al almacenamiento alternativo.
3. Un fallo de escritura del PDF podía propagarse como error interno. Ahora devuelve HTTP 503 y revierte la aprobación y la creación de registros operativos.

## Resultado automatizado

- No se detectó pérdida o duplicación de datos en los escenarios cubiertos.
- Las operaciones atómicas se revierten ante fallo de almacenamiento.
- Los conflictos no sobrescriben la versión del servidor.
- Los permisos y firmas se mantienen separados por rol.
- La carga máxima funcional probada fue de nueve remisiones y 54 especímenes.

## Pendiente físico

La automatización no sustituye estas pruebas:

- Desconexión real de una tableta durante captura.
- Cierre forzado del navegador o agotamiento real de cuota.
- Firma táctil con diferentes pantallas.
- Reinicio real del servidor durante sincronización.
- Disco del servidor realmente lleno.
- Comparación visual impresa del PDF.
- Restauración en un servidor alterno.

Usar `ACEPTACION_TRABAJO_CAMPO.md` para registrar esos resultados.
