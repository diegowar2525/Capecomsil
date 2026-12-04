# Reconstrucción de enero — opción de ensayo

## Corrección aplicada y conciliada — 4 de diciembre de 2026

Las separaciones confirmadas se aplicaron transaccionalmente a `capecomsil_ensayo_enero_reconstruido`, sin reconstruir ni reemplazar la base y sin cambios de esquema. TRANS [4,5]/[6,7] conserva el viaje 1 y añade el 145; TRANS [25,26]/[27,28] conserva el 9 y añade el 146. Se conservaron los IDs de las 327 entregas, sus tarifas, importes y relaciones con liquidaciones. La simulación previa revirtió las filas; sus consumos de secuencias explican los huecos de IDs.

Resultado verificado: 135 viajes REGISTRADOS y 9 ANULADOS; 318 entregas registradas con 1.085.000 galones y $25.592,00, más 9 anuladas con 24.000 galones y $0. Total: 144 viajes y 327 entregas. Los recorridos corregidos son 22 km MECHITA y 22 km ROCIO el 1 de enero; 22 km MECHITA y 75 km KM. 48 el 3 de enero. Combustible estimado: $6.727,58 (antes $6.724,89; diferencia +$2,69). Peajes $384,00, asignaciones de viáticos $1.440,00 y asignaciones de remuneración $4.141,20 sin cambios globales. Los registros diarios de viático y remuneración conservaron todos sus datos; solo se redistribuyeron las asignaciones por viaje.

Se conservaron documentos, pagos, liquidaciones, resoluciones, catálogos y configuraciones mediante comparación de filas de las tablas no afectadas. Desembolsos conciliados $7.085,71, cero incidencias; compras históricas de combustible $4.679,62 conservadas. Los nueve anulados siguen sin combustible. La corrección guarda evidencia anterior en importacion_decision y actualiza la huella del lote. Reejecución de la corrección: sin inserciones, huellas verificadas. Reejecución del importador actualizado: conciliación integral aprobada, cero liquidaciones creadas y repetición sin inserciones.

Código: `agrupacion-confirmada.js` y `corregir-agrupacion.js` en el perfil enero-2026. El importador con --reconstruir exige DECISIONES_AGRUPACION.json y aplica sus particiones, en lugar de aceptar uniones inferidas. Corregida la escritura del informe reconstruido a RESULTADO_RECONSTRUCCION.json. Siete pruebas unitarias aprobadas (cuatro del agrupador y tres del contrato de decisiones). No se ejecutó una carga desde cero con este ajuste; sí la corrección real y la verificación integral sobre el ensayo existente. No hubo promoción a producción ni comprobación visual nueva.

Informes en `.local-migracion/enero-2026-anulados-costos/`: SIMULACION_SEPARACIONES_20261204.json, RESULTADO_SEPARACIONES_20261204.json, REPETICION_SEPARACIONES_20261204.json y RESULTADO_RECONSTRUCCION.json. Este estado sustituye las menciones anteriores a corrección pendiente.


## Agrupación de enero confirmada por completo — 4 de diciembre de 2026

El usuario confirmó todos los casos E001–E101 como UN SOLO VIAJE por caso. Las 115 uniones de la auditoría original quedan revisadas, incluidas las 14 confirmaciones anteriores. Resultado: 144 viajes (135 registrados y 9 anulados), con las 327 entregas conservadas. Las dos correcciones frente al agrupador anterior son [4,5]/[6,7] y [25,26]/[27,28].

Decisiones persistidas en DECISIONES_AGRUPACION.json e informe AUDITORIA_AGRUPACION_CONFIRMADA_20261204.json dentro de `.local-migracion/enero-2026-anulados-costos/`. Verificados huella del paquete, ausencia de duplicación/pérdida de filas y capacidad de cada partición. No se modificó SQL ni importacion.json: la base reconstruida anterior todavía requiere aplicar las correcciones y volver a conciliar recorridos, costos e idempotencia. Los importes de combustible previos no se consideran revalidados por confirmar la agrupación.

Para otros meses, enero es una referencia revisada, no una garantía de precisión automática. Las coincidencias de capacidad, destinos y datos diarios no prueban unión; no convertir las dos separaciones de enero en reglas universales por gasolinera o vehículo. Mantener revisión de ambigüedades y las decisiones explícitas del período.


## Tabla completa pendiente — 4 de diciembre de 2026

Confirmados como UN SOLO VIAJE: TRANS 74–77 (cuatro entregas), 78–80 (tres) y 85–88 (cuatro). DECISIONES_AGRUPACION.json contiene 14 casos confirmados. Nueva revisión AUDITORIA_AGRUPACION_REVISION_20261204_05.json: 101 casos pendientes y 144 grupos provisionales. CASOS_PENDIENTES_ENERO.json enumera todos los pendientes E001–E101, incluidos los de un solo destino, con filas y detalles completos. Cada caso propone un viaje, sin darlo por confirmado; se admite indicar varias particiones por filas. No se cambió SQL ni importacion.json. Verificadas huella, cobertura y capacidad.


## Cuarta ronda confirmada — 4 de diciembre de 2026

- TRANS 54–57, 6 de enero, GBN8495/ORTEGA: UN SOLO VIAJE con cuatro entregas a 2JIPIJAPA y 3JIPIJAPA.
- TRANS 64–66, 7 de enero, AAJ0810/PEREZ: UN SOLO VIAJE con tres entregas a 1PETRILLO y 2PETRILLO.
- TRANS 67–69, 7 de enero, GBN8495/ORTEGA: UN SOLO VIAJE con tres entregas a 2JIPIJAPA y 3JIPIJAPA.

Guardado en DECISIONES_AGRUPACION.json y `.local-migracion/enero-2026-anulados-costos/AUDITORIA_AGRUPACION_REVISION_20261204_04.json`. Once casos confirmados, 104 pendientes y 144 grupos provisionales. Verificadas huella del paquete, cobertura exacta y capacidades; sin modificaciones en SQL ni importacion.json. Próximas consultas: TRANS 74–77, 78–80 y 85–88. No extrapolar las confirmaciones a otros viajes.


## Tercera ronda confirmada — 4 de diciembre de 2026

TRANS 35–37 y 38–40 (5 de enero, GBN8495/ORTEGA): dos viajes independientes, cada uno con tres entregas a las dos Jipijapa. TRANS 51–53 (6 de enero, AAJ0810/PEREZ): un solo viaje con tres entregas a los dos Petrillo.

Decisiones guardadas en DECISIONES_AGRUPACION.json y revisión conservada en `.local-migracion/enero-2026-anulados-costos/AUDITORIA_AGRUPACION_REVISION_20261204_03.json`: ocho casos confirmados, 107 pendientes y 144 grupos provisionales. Verificadas huella, cobertura de filas y capacidades; sin cambios en SQL ni en el paquete importado. Próximos casos: 54–57, 64–66 y 67–69. Preferencia expresa del usuario: indicar claramente UN SOLO VIAJE o DOS VIAJES INDEPENDIENTES y detallar las entregas dentro de cada viaje; evitar la etiqueta ambigua «entregas agrupadas».


## Segunda ronda confirmada — 4 de diciembre de 2026

- TRANS 4–7, 1 de enero, GNE0711/GUERRERO: dos viajes, [4,5] a MECHITA y [6,7] a ROCIO, cada uno con dos entregas. No corresponde el tramo MECHITA → ROCIO entre estas entregas.
- TRANS 18–21, 3 de enero, GBN8495/ORTEGA: un viaje de cuatro entregas a 2JIPIJAPA y 3JIPIJAPA.
- TRANS 22–24, 3 de enero, RAB3947/AREVALO: un viaje de tres entregas a 1PETRILLO y 2PETRILLO.

Confirmaciones incorporadas a DECISIONES_AGRUPACION.json. Auditoría nueva: `.local-migracion/enero-2026-anulados-costos/AUDITORIA_AGRUPACION_REVISION_20261204_02.json`. Cinco casos confirmados, 110 pendientes y 144 grupos provisionales, no definitivos. Conservadas las revisiones previas; verificados huella del paquete, cobertura exacta de filas y capacidad de las particiones. Sin cambios en SQL ni en importacion.json. Próximas consultas: TRANS 35–37, 38–40 y 51–53. No extrapolar confirmaciones a otros días.


## Confirmaciones del libro físico — 4 de diciembre de 2026

- TRANS 25–28, 3 de enero, GNE0711/GUERRERO: dos viajes, [25,26] a MECHITA (2000 EXTRA y 1000 DIESEL) y [27,28] a KM. 48 (1000 SUPER y 2000 EXTRA). Revocada la unión anterior y su tramo MECHITA → KM. 48 para estas filas.
- TRANS 41–44, 5 de enero, JAA2001/VICUÑA: un viaje de cuatro entregas confirmado, [41,42,43,44].

Decisiones persistidas en `.local-migracion/enero-2026-anulados-costos/DECISIONES_AGRUPACION.json`, vinculadas a la fuente y huella del paquete. Nueva revisión `AUDITORIA_AGRUPACION_REVISION_20261204.json`; se conserva la auditoría original. Quedan 113 casos de unión pendientes; 143 grupos provisionales al aplicar solo estas confirmaciones (no un conteo definitivo). No se modificó SQL ni el paquete importado. La capacidad completa no demuestra unión, y cambiar de destino no demuestra separación. No extrapolar estas decisiones a otras fechas. Próximas consultas: filas 4–7, 18–21 y 22–24.


## Revisión de agrupaciones solicitada — 3 de diciembre de 2026

El usuario cuestionó la agrupación automática y pidió revisar enero primero, consultando los casos ambiguos. Esta decisión sustituye la aceptación de los 133 viajes registrados como agrupación física definitiva. La conciliación y la idempotencia anteriores no demuestran que las entregas correspondan al mismo viaje. No utilizar esa agrupación como verdad confirmada para continuar noviembre.

Auditoría offline ejecutada con `server/scripts/migracion/auditar-agrupacion.js`: 327 entregas, 142 grupos anteriores, 115 uniones pendientes de confirmación, 58 con varios destinos y ninguna unión de filas no contiguas. Informe conservado en `.local-migracion/enero-2026-anulados-costos/AUDITORIA_AGRUPACION.json`, con huella del paquete y detalles completos. No se alteró la base ni el paquete importado. Las cuatro unitarias del agrupador anterior pasan; no validan la realidad de los viajes.

Se localizó `../Documentos varios/ENERO -2026-new.xlsm` y se verificó su SHA-256 contra el paquete. Lectura sin guardar: columna B de las 327 filas con 305 rellenos blancos (tema 0), 14 rojo/naranja y 8 amarillos, sin reglas de formato condicional. No asumir que estos colores tienen el significado de las marcas recientes de noviembre.

Criterio de revisión: coincidencia de fecha/vehículo/chofer/terminal/estado y capacidad son condiciones de compatibilidad, no evidencia suficiente de unión. Un cambio de destino o una carga parcial tampoco prueban separación. Registrar particiones explícitas confirmadas antes de preparar correcciones; conservar los anulados y costos históricos. Primeras consultas: TRANS 25–28 (3 de enero, GNE0711, MECHITA/KM. 48) y 41–44 (5 de enero, JAA2001, ROCIO/MECHITA/SAN JACINTO/KM. 48).

Noviembre: filas TRANSP 160 y 161 confirmadas por el usuario como dos viajes independientes. Revocada la inferencia del recorrido BBHY SILVAN 1 → MECHITA para esas entregas; una distancia confirmada no prueba que el recorrido se haya realizado. La agrupación preliminar de noviembre queda pendiente de revisión.


Decisiones confirmadas el 3 de diciembre: agrupación por fecha, placa, chofer, terminal y estado en orden de fila, hasta capacidad; cada anulado de Santa Martha permanece separado y sin combustible. Se conserva cada detalle y clave de origen. Los recorridos entre estaciones son bidireccionales sin peajes (recorridos-confirmados.js). Los tanques propios se registran en capacidad_combustible, sin modificar capacidad_transporte.

El paquete anterior no se modifica. La opción --reconstruir cambia la identidad del lote y requiere una base nueva. No usar promover-enero.js ni sustituir producción.

Desde server/, después de copiar los archivos:
```powershell
node --test test/agrupar-entregas.test.js
node scripts/migracion/perfiles/enero-2026/importar-enero.js --base capecomsil_ensayo_enero_reconstruido --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --crear --reconstruir
node scripts/migracion/perfiles/enero-2026/importar-enero.js --base capecomsil_ensayo_enero_reconstruido --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --reconstruir
```
Resultado esperado previo a SQL: 133 registrados físicos (318 detalles), 9 anulados (9 detalles), 142 viajes totales. Comprobación offline del paquete real: todos los trayectos necesarios están definidos. No se ejecutó PostgreSQL en este entorno; verificar restricciones, conciliación ($7085,71), ausencia de incidencias, segunda ejecución sin inserciones y 9 anulados sin combustible antes de aceptar. Se escribe RESULTADO_RECONSTRUCCION.json separado.

Pendiente: herramienta administrativa de recálculo, integración PostgreSQL y paquete definitivo de noviembre. El nuevo motor mensual ya calcula combustible desde tramos; reutilizar agrupador en preparación de noviembre. No recalcular los 88 registros legados individualmente.
