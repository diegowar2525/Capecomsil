# Capecomsil — Continuidad técnica: vigencias y migración de enero de 2026

## Plan de edición de vigencias

La primera etapa se limita a **Trayectos, peajes y viáticos**. El panel **Vigencias** permite consultar cada sentido, agregar un período, dividir una vigencia o corregir su intervalo e importe. Compara la línea de tiempo en hora de Ecuador, el importe para un viaje pendiente y los importes de viajes guardados. La migración 095 conserva las versiones y referencias aplicadas. El historial general de peajes y viáticos se sustituye por la consulta dentro del trayecto.

La segunda etapa incorpora **Vigencias históricas** al catálogo **Configuración de remuneración**. Usa el mismo editor para el importe diario y el adicional por domingo o feriado. La migración 096 permite reemplazar una vigencia sin modificar las referencias ni los importes diarios aplicados. La vista previa compara las remuneraciones generadas con los importes que resultarían de la propuesta bajo sus mismas condiciones de trabajo.

El catálogo de **Choferes** ofrece un panel de **Períodos de trabajo** para editar el primer ingreso y los reingresos por fecha de Ecuador, con fin inclusivo. La migración 097 registra las revisiones y conserva la cobertura aplicada a las remuneraciones generadas cuando cambia el período que las cubría. La vista previa muestra la cobertura propuesta y compara los viajes y remuneraciones de las fechas afectadas.

**Configuración** agrupa Trayectos, las tarifas por gasolinera y terminal, las tarifas por capacidad y **Parámetros operativos**. Esta última pantalla muestra los valores vigentes de remuneración y combustible y abre su historial desde la acción **Vigencias**. **Catálogos** contiene Feriados. El editor permite agregar un período, corregirlo o dividirlo con vista previa automática. La migración 098 conserva las referencias aplicadas de combustible y tarifas y audita las revisiones. Las tarifas se administran por combinación de gasolinera y terminal o por gasolinera y capacidad.

Las gasolineras abren el panel de **Vigencias de modalidad de tarifa** desde la acción de la fila. Permite agregar, corregir y dividir períodos, con comparación de modalidades en viajes guardados. La migración 099 conserva las filas reemplazadas, evita solapamientos entre revisiones activas y permite auditar estas operaciones. Los viajes existentes conservan sus referencias e importes aplicados.

Las siguientes etapas incluyen la mejora de la edición de las vigencias de **viático diario** y el acceso desde el formulario de Viajes. La corrección de costos ya guardados se mantiene como una operación independiente. La regla de $5 por segundo viaje corto conserva su configuración actual.

## Viáticos por ruta — migración 063

La carga histórica conserva el cálculo diario original. La migración 063 activa el cálculo nuevo desde su aplicación y carga importes iniciales en los trayectos identificados del catálogo. En Trayectos, el campo **Viático por viaje** se guarda en el sentido terminal → gasolinera y conserva sus vigencias. Para viajes con varias entregas se usa el mayor importe vigente entre las rutas del terminal de carga a cada entrega. Agregar el retorno como destino final adicional no agrega viático.

Por chofer y fecha, cada viaje programado aporta su importe al total. Si el día no tiene viajes con viático programado, el segundo viaje corto aporta $5. Todas las entregas del viaje deben ser de los trayectos considerados cortos. Desde La Troncal se incluyen Mechita, KM. 48, Rocío, Río Verde, San Jacinto y Cecilia. Desde Pascuales se incluyen Guayacanes, 1Petrillo y Perimetral. Los importes reales se siguen resolviendo por chofer y día. Los peajes automáticos en cero se omiten en la operación ordinaria. Se conservan las resoluciones, los registros previos y la reproducción de costos en cargas históricas.

## Cobertura anual de peajes y viáticos — 8 de diciembre de 2026

En `capecomsil_ensayo_enero_abril_mi_revision` se completó la cobertura del 1 de enero de 2026 al 1 de enero de 2027 exclusivo. Viático diario de $12,00 y 65 trayectos con peaje configurado. Se agregaron vigencias solo en huecos para conservar las referencias históricas. Pascuales → CADME CORP mantiene $0,00 en enero y $6,00 desde febrero. Se verificó que repetir el ajuste no inserta filas y que el lote de abril conserva sus huellas. Informe `.local-migracion/revisiones/capecomsil_ensayo_enero_abril_mi_revision/COBERTURA_ANUAL_COSTOS_2026.json`.

## Reconstrucción limpia para revisión manual — 8 de diciembre de 2026

El lanzador `server/scripts/migracion/revision-enero-abril.js` creó `capecomsil_ensayo_enero_abril_revision_20261208` desde el esquema vacío y cargó enero a abril, incluidos los diez pagos complementarios de bancarización de enero y febrero. Se conciliaron 491 viajes, 1.152 entregas y 13 cheques de bancarización por $23.880,46. Se repitieron febrero, marzo y abril sin inserciones. El informe y los paquetes con IDs de la nueva base quedaron en `.local-migracion/revisiones/capecomsil_ensayo_enero_abril_revision_20261208/`. El README de migración indica cómo abrir esta base en la aplicación local con las tareas programadas desactivadas.

## Ensayo acumulado hasta abril de 2026 — 8 de diciembre de 2026

Base `capecomsil_ensayo_abril_validado_20261208`. El paquete `.local-migracion/2026/04/validacion-abril-final.json` se simuló, cargó y repitió sin inserciones. Conserva enero, febrero y marzo. Abril suma 133 viajes, 326 entregas, 1.101.000 galones, $29.662,75 de transporte y 12 liquidaciones en borrador. Ricardo registra $34,51 por el 11 de abril. Los comprobantes 1834, 1889 y 1894 se vincularon a los viajes acordados, preservando las fechas de desembolso.

BBHY SILVAN 1 conserva $68,73 de retención confirmada. La lubricadora se cargó como gasto adicional de $25,00. El comprobante 1852 se dividió en $4,00 de guantes y $51,00 de viático repartido entre los viajes de Arévalo del 13 y 14 de abril. El cheque 888 de $800,00 conserva la clasificación provisional de la migración 061. La aplicación a producción sigue pendiente. Ver el resultado de reejecución `.local-migracion/2026/04/informes/capecomsil_ensayo_abril_validado_20261208-b37dab9e7a09-1796757347598.json`.

## Ensayo acumulado hasta marzo de 2026 — 8 de diciembre de 2026

Base validada `capecomsil_ensayo_marzo_cierre_20261208`. Marzo se simuló, cargó y repitió sin inserciones. Conserva los 144 viajes de enero y los 97 de febrero. Marzo suma 116 viajes registrados, un anulado sin despacho, 285 entregas, 994.000 galones y $23.229,00 de transporte. Se conciliaron 11 liquidaciones en borrador, incluido el recargo de Río Verde por $41,67, y 13 cheques de bancarización acumulados por $23.880,46. Se excluyó `FACTURACION` por confirmación del usuario.

El comprobante 1761 se cargó por $99,00 íntegros como combustible. Los $12,00 del comprobante 1775 del 14/03 se asociaron al viaje de Pérez del 12/03 a BABA SILVAN 2 (TRANSP 107–108), por ser el más cercano por esa ruta. Los viáticos de varios días se repartieron en días consecutivos dentro de marzo como supuesto del ensayo. Los peajes sin cambio documentado reutilizan el último importe del catálogo acumulado. La migración 060 distingue el préstamo recibido y el pago de sueldo histórico; la base operativa sigue pendiente de alta o promoción.

Paquete `.local-migracion/2026/03/validacion-marzo-cierre.json`; comprobaciones `.local-migracion/2026/03/informes/VERIFICACION_SQL_CIERRE_MARZO.json` e informe de repetición `capecomsil_ensayo_marzo_cierre_20261208-e34c40d7cf86-1796745495248.json` en la misma carpeta de informes.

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


## Contexto vigente integrado — 3 de diciembre de 2026

Prevalece el contexto confirmado en [MIGRACION_NOVIEMBRE_2026.md](MIGRACION_NOVIEMBRE_2026.md). Enero reconstruido: 133 viajes registrados, 9 anulados, 327 entregas, 1.085.000 galones y $25.592,00 de transporte; desembolsos $7.085,71, cero incidencias, combustible estimado $6.724,89 y compras históricas $4.679,62. Idempotencia y revisión visual confirmadas por el contexto recibido; no repetidas en esta sesión. Usar `capecomsil_ensayo_enero_reconstruido` como base acumulada, sin reconstruir enero ni eliminar la base original. Los nueve anulados conservan costos sin combustible.

Noviembre: 331 entregas incluidas tras excluir 15 CARRO APARTE, 1.367.000 galones y $34.275,00 de transporte corregido (+$500 CENTRAL). Agrupar por fecha, vehículo, chofer, terminal y estado, en orden de fila hasta capacidad. Calcular combustible desde tramos, conservar costos diarios y distinguir tanque propio de capacidad de transporte. Las identidades, distancias, tarifas, peajes y excepciones confirmadas están detalladas en el documento mensual y en `.local-migracion/2026/11/decisiones.json`.

Continuar con agrupación, recorridos faltantes, catálogos y vigencias, conciliación operativa/financiera, manifiesto y ensayo idempotente con conservación de enero. Integración PostgreSQL del recálculo pendiente de comprobar. No promover a producción. Los estados incompatibles de los apartados siguientes son históricos.

## Actualización del 3 de diciembre de 2026: migración mensual

Se reestructuraron los scripts en `server/scripts/migracion/`: motor mensual, catálogos confirmados, extracción de libros y perfil aislado de enero. Las ubicaciones anteriores de los ocho scripts de enero son entradas compatibles. Procedimiento y contrato en [migracion/README.md](../server/scripts/migracion/README.md).

El motor mensual agrega lotes a un ensayo existente, no reemplaza bases ni reutiliza la promoción de enero. Exige referencias con identidad y confirmación, vigencias válidas, evidencia y controles económicos. Mantiene costos automáticos, resolución histórica, trazabilidad de pagos y protección de registros anteriores. No crea automáticamente choferes, vehículos o rutas. Un mes previamente cargado con otro paquete se rechaza; las correcciones requieren revisión explícita.

Verificación ejecutada: unitarias de costos de enero 3/3; ensayo real de enero con dos importaciones, $7.085,71, cero incidencias, segunda sin inserciones; pruebas mensuales 3/3, incluyendo PostgreSQL con datos sintéticos en orden enero → noviembre → febrero, pago de noviembre contra factura de enero, rollback y conservación. Bases temporales eliminadas. No equivale a conciliar ni importar noviembre real.

Se recibió `NOVIEMBRE-2026.xlsm`. Fuente archivada sin modificar en `.local-migracion/2026/11/fuentes/`; extracción tipada y decisiones en la misma carpeta mensual. El usuario confirmó excluir CARRO APARTE y las equivalencias PETRILLO1 → 1PETRILLO, PERIMORTAL → PERIMETRAL, GUAYACAN → GUAYACANES. Ver [MIGRACION_NOVIEMBRE_2026.md](MIGRACION_NOVIEMBRE_2026.md). El manifiesto sigue BORRADOR; no se cargaron movimientos reales ni se modificó la base principal. Se consultaron catálogos en solo lectura.

Los apartados posteriores conservan el historial de enero. Consultar la actualización más reciente y verificar el código antes de continuar.

**Última regla vigente (057):** Santa Martha mantiene sus nueve viajes ANULADOS y conserva costos. Se revoca la conversión a REGISTRADO y también el uso propuesto de 62 km efectivos: el usuario indicó mantener combustible pendiente, sin distancia asignada. Ver [057](../database/migrations/057_viajes_anulados_costos.md). Nuevo paquete `enero-2026-anulados-costos`, ensayo `capecomsil_ensayo_enero_20261202_anulados_costos`; no promover el ensayo anterior. Los apartados previos sobre 327 realizados quedan sustituidos. Producción esperada: 318 realizados, 9 anulados; desembolsos conciliados $7.085,71.

**Estado vigente de conciliación, 2 de diciembre:** sustitución por PCO0466 aplicada en TRANS 72–73, 114–115 y 136–137, asociadas a 1640/1644/1650. Exclusión completa de 1626 ($54), 1630 ($24) y FLETE 1661 ($120), con evidencia conservada. Ensayo PostgreSQL final sin incidencias, $7.085,71 conciliados y segunda importación sin inserciones; base principal intacta. Este estado sustituye los pendientes indicados abajo. Detalle en el primer apartado de [DECISIONES_ENERO_2026.md](DECISIONES_ENERO_2026.md); promoción e integración general siguen sujetas a sus controles pendientes.

**Decisión posterior del 2 de diciembre:** FLETE 1661 excluido por $120, con evidencia conservada y sin descuento salarial inventado. Ensayo repetido: $7.163,71 incluidos, cinco incidencias de peajes por $78; segunda importación sin inserciones. Ver el apartado inicial de DECISIONES_ENERO_2026.md, que sustituye los seis pendientes mencionados abajo.

**Actualización del 2 de diciembre de 2026:** consultar [DECISIONES_ENERO_2026.md](DECISIONES_ENERO_2026.md) antes de continuar la importación. Registra las correcciones autorizadas, el ensayo PostgreSQL con idempotencia verificada y las seis incidencias conservadas por $198. Sus decisiones sustituyen los desgloses y asociaciones anteriores indicados más abajo; no se ha promovido la base principal.

**Corte:** 1 de diciembre de 2026. **Próxima tarea: paso 4, validación integral en ensayo.** Este documento recoge las decisiones de la conversación y los contratos de los paquetes entregados; verificar su presencia efectiva en el repositorio local antes de actuar.

## 1. Objetivo y estado

Adaptar la migración histórica de `ENERO -2026-new.xlsm` al sistema actual, que genera costos operativos automáticamente y permite resolver los que corresponden. Antes de modificar el importador, se decidió unificar las vigencias de configuraciones y tarifas en todas las capas.

| Paso | Estado |
|---|---|
| 1. PostgreSQL: migración 055 y corrección | 055 aplicada; el 1/12/2026 se confirmó y corrigió la función instalada que aún conservaba TG_ARGV sin COALESCE. Altas consecutivas verificadas en tabla temporal |
| 2. Backend | 19/19 unitarias y 1/1 integración real aprobadas según salida de terminal del usuario |
| 3. Frontend | Implementado; pruebas específicas y navegador con API simulada aprobados. Pendiente validación integral contra ensayo |
| 4. Validación integral y actualización de suite anterior | Pendiente |
| 5. Adaptación del importador histórico | Pendiente |
| 6. Ejecución y conciliación en ensayo | Pendiente |

No se ha autorizado despliegue a producción. Las pruebas específicas aprobadas no equivalen a validar todo el sistema.

## 2. Contrato de vigencias aprobado

Las configuraciones deben comenzar automáticamente en la fecha y hora actuales de Ecuador (`America/Guayaquil`) y cerrar la vigencia anterior del mismo ámbito, sin borrar ni anular la fila histórica. Se permiten múltiples cambios intradía. La migración histórica puede indicar fechas explícitas, pero no saltarse integridad ni solapamientos.

| Tabla | Ámbito |
|---|---|
| `configuracion_combustible` | Global |
| `configuracion_viatico` | Global |
| `configuracion_remuneracion` | Global |
| `configuracion_peaje_trayecto` | Trayecto |
| `tarifa` | Gasolinera y terminal |
| `tarifa_capacidad` | Gasolinera y capacidad |
| `modalidad_tarifa_gasolinera` | Gasolinera |

- `vigente_desde` y `vigente_hasta`: TIMESTAMP civil de Ecuador; intervalo semiabierto `[inicio, fin)`, `tsrange(vigente_desde, vigente_hasta, '[)')`. NULL en el fin significa intervalo abierto. El fin de una vigencia coincide con el inicio de la siguiente.
- `fecha_inicio` y `fecha_fin` siguen siendo DATE para compatibilidad de presentación. `fecha_fin` es el último día tocado por el intervalo y puede coincidir con el inicio de otra vigencia. No sirven para elegir configuraciones intradía.
- `gestionar_vigencia_instante()` centraliza el alta ordinaria y cierre automático dentro de la transacción. Omitir fechas e instantes en INSERT ordinarios. Si hay períodos futuros que solapan o referencias incompatibles, se rechaza la operación.
- Carga histórica: una fecha final inclusiva se transforma en el inicio del día siguiente. Se pueden insertar fechas o instantes explícitos por SQL sin cierre automático; mantener restricciones. Al importar gasolineras, usar `SET LOCAL capecomsil.carga_historica = 'on'` dentro de la transacción para omitir inicialización automática de modalidad; crear las modalidades históricas necesarias. Este modo no es un bypass general de restricciones ni un parámetro de API. Una gasolinera ordinaria recibe modalidad POR_TERMINAL.

### Archivos y corrección de paso 1

- `database/schema.sql` actualizado, `database/migrations/055_vigencias_instante.sql`, posterior a 054, `server/scripts/aplicar-vigencias-instante.js`, `database/tests/055_vigencias_instante.test.sql`.
- Paquete entregado: `capecomsil_paso1_vigencias_corregido.zip`; corrección independiente `corregir_vigencia_055.sql`.
- El test inicial falló con SQLSTATE 22004: FOREACH no admite array nulo cuando el trigger global no recibe argumentos. Corrección: `FOREACH clave IN ARRAY COALESCE(TG_ARGV, ARRAY[]::TEXT[]) LOOP`. Confirmar que el esquema y función instalados contienen la corrección. El usuario reportó ROLLBACK al repetir el test; es el final previsto para revertir filas de ensayo (las secuencias pueden avanzar). No reaplicar 055 sobre una base donde ya existe.

### Incidencia real 22004 al registrar remuneración — 1 de diciembre de 2026

El POST de configuración de remuneración devolvió 500/SQLSTATE 22004. Una consulta de solo lectura a la base configurada en `server/.env` confirmó que `public.gestionar_vigencia_instante()` todavía contenía `FOREACH clave IN ARRAY TG_ARGV LOOP`, aunque `schema.sql` y el archivo local de 055 ya estaban corregidos. No era un problema de fechas del frontend. El script de aplicación anterior omitía la corrección cuando detectaba 055 instalada.

Se añadió `database/corregir_vigencia_055.sql`, corrección idempotente que conserva la definición instalada y sustituye únicamente esa línea; rechaza definiciones desconocidas. `server/scripts/aplicar-vigencias-instante.js` ahora aplica también esta corrección puntual si 055 ya existe, sin reaplicar la migración. Se añadió `server/scripts/corregir-vigencia-055.js`: sin argumentos comprueba en solo lectura; con `--aplicar` corrige transaccionalmente y verifica dos altas y el cierre anterior en una tabla temporal sin tocar filas ni secuencias reales.

Se ejecutó con autorización `node scripts/corregir-vigencia-055.js --aplicar`: COMMIT correcto y prueba temporal aprobada. Las 19 unitarias específicas del backend también pasaron. No se creó una remuneración real desde la API para comprobar el formulario ni se ejecutó la suite integral. El usuario puede reintentar guardar; la modificación de la función no requiere reiniciar PostgreSQL o el backend.

## 3. Backend del paso 2

Paquete entregado: `capecomsil_paso2_backend.zip` (solo archivos modificados/nuevos). Incluye modelos, servicios, validadores, errores, `server/src/utils/vigencias.js` y dos tests. Revisar el código local y `README-paso2.md` si está disponible.

### API y mutaciones

- POST: no requiere fechas; crea una fila nueva y el trigger cierra la anterior del mismo ámbito. Los campos de calendario antiguos se descartan; los instantes enviados por cliente no llegan a SQL (validadores estrictos los rechazan).
- GET: incluye fechas de calendario y `vigente_desde`/`vigente_hasta` como texto de hora civil de Ecuador. No convertir indiscriminadamente a Date UTC o perder microsegundos en comparaciones de backend.
- PUT: sustituye una configuración vigente creando otra fila con **nuevo ID**. No modifica importes ni referencias históricas. No permite cambiar el ámbito; para otro grupo se registra una configuración propia. Una fila cerrada devuelve 409.
- DELETE: finaliza la vigencia, no elimina físicamente. Si ya está cerrada devuelve 409. Los controles históricos pueden impedir el cierre.
- Tarifas: alta inactiva no admitida; PUT `estado:false` cierra la vigente y conserva el estado histórico de la fila. Una tarifa histórica puede mantener `estado=true`. Reactivar implica nueva vigencia. Modalidades: cada cambio válido crea un nuevo período.

### Viajes y costos diarios

`viaje.fecha_inicio` es DATE en el esquema actual. `instante_configuracion` es un TIMESTAMP de selección de configuraciones, **no** hora real de conducción. Se calcula una sola vez tras el bloqueo transaccional mediante `instante_para_fecha`: para hoy se usa instante de registro; para otra fecha, último microsegundo del día operativo (convención existente). Se utiliza para modalidad, tarifa, capacidad, peajes y combustible. Se conserva al editar sin cambio de fecha. Viajes anteriores a 055 pueden tener NULL; mantener referencias originales y aplicar reglas de intersección/selección de 055 cuando se añadan referencias. No inventar horas históricas. Cambio de fecha obtiene nueva referencia; cambio de vehículo exige reevaluar capacidad; corrección de recorrido conserva peajes de tramos no modificados y usa configuración de combustible original si conserva fecha.

Viáticos y remuneraciones son por chofer y día. **Regla confirmada:** si ya existe el costo diario, un cambio de configuración intradía no modifica su referencia ni importe ni genera otro registro diario. El reparto entre viajes puede variar conforme a las reglas existentes, sin sustituir el importe diario. Si todavía no existe costo diario, `instante_costo_diario(chofer, fecha)` utiliza la referencia más temprana disponible de viajes registrados o la referencia del día. La función SQL de remuneración y el servicio de viáticos conservan la configuración original. No alterar resoluciones existentes al recalcular sin verificar invariantes.

### Pruebas ya ejecutadas por el usuario

Desde `server/`:

```powershell
node --test test/vigencias-instante-unit.test.js
# tests 19, pass 19, fail 0, skipped 0
node --test test/vigencias-instante.integration.test.js
# Conectado a PostgreSQL; tests 1, pass 1, fail 0, skipped 0
```

Unitarias: altas de las siete configuraciones, descarte de fechas históricas, selección por intervalo, edición/cierre, precisión y conservación de viático diario. Integración: altas intradía, costos diarios y tarifas por instante. Ejecutar integración únicamente apuntando a ensayo; crea y elimina un esquema independiente.

## 4. Paso 3: adaptación del frontend

Inspeccionar el `client/` real, localizar formularios, columnas, servicios API y acciones de los siete módulos, incluidas modalidades y peajes que ya tenían vigencia por instante. No reemplazar el cliente entero ni modificar importación en esta etapa.

Criterios de aceptación:

1. Retirar fechas editables de inicio/fin de altas y ediciones ordinarias; no enviarlas en payloads. Mantener fechas en detalle, tablas y filtros cuando proceda. Mostrar fecha y hora de Ecuador de forma consistente, sin desplazamiento por zona horaria del navegador.
2. Mostrar vigencia temporal mediante `vigente_desde`/`vigente_hasta`, no únicamente `estado` ni DATE. Distinguir vigente, finalizada y futura si existen datos históricos/programados. En un intervalo, inicio incluido y fin excluido. No tratar todo fin NULL como vigente si el inicio es futuro.
3. Edición solo para configuración vigente y ámbito inmutable; explicar que guardar crea una nueva versión y finaliza la anterior. Refrescar datos desde servidor tras POST/PUT/DELETE, sin asumir que PUT devuelve el ID original. Selecciones, detalle, filtros y paginación deben quedar coherentes.
4. Cambiar eliminar por finalizar vigencia; usar mensajes y acción/icono apropiados, no prometer borrado. Mantener permisos y acciones deshabilitadas según el patrón del sistema. Las filas históricas deben ser consultables, no modificables; tratar 409 adecuadamente. Una eventual discrepancia entre la indicación de ocultar acciones históricas en README-paso2 y el patrón existente de acciones visibles deshabilitadas debe resolverse preservando la convención de interfaz del proyecto y sin habilitar operaciones inválidas.
5. Reutilizar componentes, estilos y utilidades; comprobar responsive y accesibilidad. Revisar campos de modalidad/tarifas en formularios de gasolinera y cualquier consumidor de fechas de vigencia. Mantener el comportamiento de otros módulos.
6. Ejecutar los scripts de build/lint/test disponibles en `client/package.json`; documentar resultados. Comprobar al menos alta y edición intradía, cierre, lectura histórica, errores de permisos/409 y refresco de lista, idealmente contra backend de ensayo. No declarar validación visual o end-to-end si no se ejecutó.

Texto de ayuda propuesto: «La nueva configuración entrará en vigencia inmediatamente y finalizará la configuración anterior». Para finalizar manualmente, advertir que deja de estar disponible para nuevos registros que requieran esa configuración hasta que se cree una nueva.

### Implementación local y comprobaciones del paso 3 — 1 de diciembre de 2026

- Los siete módulos reutilizan `client/src/domain/vigencias.js`: instantes civiles de Ecuador, precisión de microsegundos, intervalos semiabiertos, columnas de inicio/fin y estado temporal, filtro de vigencia y acciones condicionadas. Los campos DATE se mantienen en los filtros de calendario existentes, pero se retiraron de los formularios y payloads ordinarios.
- Edición con ámbito inmutable y nueva versión; históricos/futuros consultables con acciones deshabilitadas. Finalización conserva el permiso DELETE existente y personaliza icono, confirmación y mensaje sin cambiar las eliminaciones de otros módulos. El catálogo conserva su recarga del servidor tras mutar y permite actualizar ante 409.
- Modalidades de gasolineras sin fecha editable y con ayuda corregida. Peajes siguen gestionándose desde Trayectos; el alta desde Viajes también es inmediata, recarga el historial para recoger el cierre anterior y usa el último microsegundo del día para previsualizar otras fechas.
- Pruebas específicas: `node --test --test-concurrency=1 test/vigencias.test.js test/catalogos.test.js test/trayectos-peajes.test.js test/viajes.peajes.test.js test/detalle-unificado.test.js test/estructura.test.js`, desde `client/`: **20/20**. Incluyen aceptación de los payloads por los siete validadores actuales del backend, sin conexión a PostgreSQL.
- `node test/vigencias.browser.cjs`: **aprobado** en Edge headless con Playwright (módulo disponible mediante `PLAYWRIGHT_MODULE`). API simulada: alta/edición intradía en Tarifas, nuevo ID, refresco, cierre, consulta histórica, permisos y respuestas 409/403. Navegador en zona Asia/Tokyo; presentación mantiene Ecuador. Cierre móvil desde detalle a 390×844 verificado y captura inspeccionada. No equivale a E2E contra backend real ni a inspección visual de todas las pantallas.
- `npm run build`: aprobado. `npm run lint`: sin errores, tres advertencias existentes en `AppLayout.jsx` y `useResumen.js`.
- Suite general local: `node --test --test-concurrency=1 test/*.test.js test/*.test.cjs`: **83 pruebas, 77 aprobadas y 6 fallidas**. Pendientes ajenos a los cambios de vigencias: tres aserciones en `acciones-ui.test.js` (ocultar/deshabilitar, impresión y ubicación de acciones), una en `catalogo-filtros.test.js` (estado agrupado de Trayectos), una en `columnas-listado.test.cjs` (espera Tipo de gasto retirado) y una en `plantillas.test.js` (Resumen accede a `window` durante SSR). Los tres fallos de acciones se reprodujeron también con la función de organización anterior a este cambio. No se alteraron estas reglas para hacer pasar pruebas antiguas.
- No se modificaron backend, SQL ni importador en esta etapa. No se ejecutó integración real ni se reaplicó 055. Falta probar el flujo completo contra una base de ensayo explícita y resolver/revisar los fallos de la suite general en el paso 4.

## 5. Paso 4: validación integral

Revisar y adaptar pruebas anteriores que asumían fechas retroactivas desde API o segundo POST con 409. No eliminar aserciones útiles: actualizar fixtures históricos mediante SQL explícito y comprobar la nueva regla. Archivos identificados: `costos-horarios.test.js`, `tarifas-capacidad.test.js`, `tarifas-api.test.js`, `remuneraciones-diarias.test.js`, `gastos-abastecimientos.test.js`, `trayectos-peajes.test.js` (método que ahora espera instante). Verificar nombres reales.

Ejecutar suite completa en ensayo; validar concurrencia, cierres con historial, viajes retroactivos/futuros, cambios de fecha/vehículo/recorrido, anulación, costos resueltos y no resueltos, preservación de importes diarios, exactitud de tarifas y peajes. Probar instalación nueva y actualización incremental si procede. No desplegar hasta superar validación y revisar fallos.

### Resultado del paso 4 — 2 de diciembre de 2026

- Suite completa backend: **142/142 aprobadas, sin fallos ni pruebas omitidas**, ejecutada en PostgreSQL de ensayo y con eliminación de la base temporal confirmada. Incluye viajes, edición/anulación, costos operativos y resoluciones, remuneraciones, tarifas, peajes, liquidaciones y concurrencia.
- Se incorporó `server/scripts/probar-ensayo.js`: crea una base vacía con nombre generado, instala `btree_gist`, ejecuta las pruebas con `DB_NAME` temporal y elimina exclusivamente esa base al terminar. No ejecuta los tests sobre la base de trabajo. Requiere permiso PostgreSQL para crear bases.
- Se adaptaron fixtures antiguos al contrato vigente: fechas históricas explícitas por SQL, modalidades históricas presentes, nuevas versiones con IDs distintos y altas concurrentes serializadas sin solapamiento. Las pruebas de migraciones antiguas completan el esquema antes de llamar al backend actual. El seed activa el modo histórico y proporciona modalidad por terminal para sus operaciones históricas.
- Se corrigió el alta de peaje desde Viajes: el catálogo de configuraciones es de solo consulta y rechazaba su POST. Ahora se usa `POST /api/trayectos/:id/peaje`, con permiso `configuraciones.crear`, reutilizando el servicio transaccional existente. Conserva observación, importe histórico y cierre inmediato del período anterior. El cliente recarga el historial.
- Suite frontend: **83/83 aprobadas**. Se actualizaron seis expectativas desfasadas y el entorno SSR de la prueba de plantillas, conservando las reglas actuales de acciones, filtros y gastos. `npm run build` aprobado; `npm run lint` sin errores, con las mismas tres advertencias en `AppLayout.jsx` y `useResumen.js`.
- Integración adicional: actualización incremental de 055 sobre esquema anterior, conversión de período histórico sin cambiar ID/importe, script SQL de las siete vigencias, dos conexiones creando remuneración simultáneamente y peaje desde recorrido con permisos e historial. Instalación nueva cubierta por las suites que cargan `schema.sql` completo.
- Se amplió la prueba intradía: editar conserva instante, tarifa, combustible y peaje originales; una resolución SIN_COSTO conserva ID y situación; un fixture legado con instante NULL conserva sus referencias; los totales diarios de ambos choferes siguen intactos. El fixture legado desactiva únicamente el trigger de asignación de instante dentro del esquema desechable, lo restaura antes de editar y mantiene las restricciones de integridad. No es un procedimiento de migración de datos reales.
- Navegador real Edge headless, zona Asia/Tokyo, sin API simulada: formulario de remuneración guardado con **32/32**, respuesta 201 e importe vigente verificado en PostgreSQL. Sin error 22004 ni errores JavaScript. Esta comprobación visual funcional no cubre todas las pantallas; la prueba anterior de tarifas con API simulada conserva su alcance separado.

Comandos reproducibles:

```powershell
# Desde server/: suite completa en una base desechable
node scripts/probar-ensayo.js
# Misma integración con navegador real; PLAYWRIGHT_MODULE debe apuntar a Playwright instalado
$env:PLAYWRIGHT_MODULE = 'C:/Users/Damián/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
node scripts/probar-ensayo.js test/vigencias-paso4.test.js
# Desde client/
node --test --test-concurrency=1 test/*.test.js test/*.test.cjs
npm run build
npm run lint
```

No se modificó el importador histórico ni se promovieron datos a producción. El siguiente trabajo es el paso 5, seguido del ensayo y conciliación del paso 6.

## 6. Paso 5: migración histórica — reglas aprobadas

El nuevo sistema distingue costos estimados generados automáticamente y costos reales resueltos. No usar el módulo de gastos adicionales como destino indiscriminado de desembolsos. Internamente `gasto` sigue participando en procesos de costos; verificar esquema y servicios actuales, no confundir tabla con módulo. La resolución manual actual corresponde a peajes y viáticos; combustible, remuneraciones y mantenimiento siguen sus mecanismos propios.

| Concepto Excel | Destino acordado |
|---|---|
| VIATICO, COMIDA | Viático del chofer; COMIDA es viático, no concepto independiente |
| PEAJE | Resolución de costo operativo del viaje |
| DIESEL | Combustible histórico; no inventar abastecimiento físico |
| ARREGLO, VULCANIZADORA | Mantenimiento correctivo del vehículo |
| MULTAS | Gasto adicional según clasificación acordada |
| COMPRA, otros | Revisar individualmente según concepto; oficina/agua son gastos adicionales |

Decisiones expresamente confirmadas:
- Los comprobantes de peajes/viáticos se registran como documentos históricos bajo proveedor genérico **Mechita**. Identificar documentos como históricos, sin afirmar que son facturas fiscales verificadas; no inventar RUC, impuestos u otros datos. Revisar restricciones de factura y detalle, y distinguir pago demostrado de mera emisión. Conservar comprobantes originales y evitar colisiones de numeración; si se necesita una clave sintética, documentarla y conservar el número de origen.
- Si un desembolso de peajes cubre varios viajes, distribuir su importe real proporcionalmente al peaje estimado de cada viaje. Redondear a centavos con asignación determinista del residuo para conservar exactamente el total. Si no hay viajes identificables o la suma de estimaciones es cero, enviar a conciliación; no duplicar ni marcar arbitrariamente como sin costo.
- Convertir arreglos y vulcanizadoras en mantenimiento correctivo asociado al vehículo. No inventar fechas/horas, materiales, cantidades o movimientos de inventario; revisar casos que no cumplen los datos mínimos del modelo.
- Conciliar comida con otros viáticos del mismo chofer/día; evitar duplicidades, no sustituir el estimado por el real. Agrupar documentos según relaciones admitidas por el esquema y servicio.
- Combustible: conservar desembolso histórico sin crear cargas físicas si faltan odómetro, galones, precio, tanque lleno u otros datos necesarios. Revisar mecanismo real de registro histórico en código actualizado.
- Nunca convertir ausencia de comprobante en «sin costo» sin evidencia. Casos sin asociación suficiente deben conservarse en un reporte de incidencias y no desaparecer del total conciliado.

### Datos de referencia de la revisión anterior (revalidar con Excel y scripts)

La revisión previa del chat reportó 88 desembolsos por $7.283,71, de los cuales $4.679,62 correspondían a combustible. Se reportaron 40 registros combinados de viáticos/peajes, 29 diésel, 6 arreglos, 3 vulcanizadoras, 3 compras, 3 multas y 4 otros. Estos son controles de referencia, no sustituyen una nueva auditoría. El comprobante 1627 (GASTO MECHITA fila 5, AREVALO, RAB3947, 02/01/2026) fue descrito con $54: $24 de viáticos (2 días de $12) y $30 de peajes; candidatos TRANS filas 14,15,22,23,24. El comprobante 1626 de ESPINOZA fue señalado como caso sin filas TRANS asociadas. Verificar antes de importar; no asumir que los candidatos son definitivos.

### Scripts existentes

En `server/scripts/`: `preparar-importacion-enero.py`, `conciliar-enero.py`, `auditar-enero.py`, `importar-enero.js`, `liquidaciones-enero.js`, `promover-enero.js`, documentación `.md`. Revisar todos los supuestos, SQL, tablas, restricciones, vigencias, modalidades, capacidad, referencias, costos diarios, resolución, facturas, pagos y conciliación. Se propuso separar lógica compleja en `costos-operativos-enero.js`, pero no es requisito si existe mejor estructura. No se ha modificado todavía el importador por estas decisiones.

La revisión previa detectó ausencia de `costo_resolucion` en el importador anterior. Verificar relaciones y reglas exactas en esquema y servicios vigentes (`costos_operativos.service.js` o nombre real) antes de insertar. Mantener vínculo de origen a factura/detalle/gasto/resolución y pago solo si corresponde. Evitar que un documento agrupado se multiplique por cada costo. Revisar también las liquidaciones aunque inicialmente no se detectaran cambios necesarios.

## 7. Paso 6: ensayo y conciliación

Usar copia/entorno de ensayo explícito, con esquema actualizado y respaldo. Preparar datos, auditar incidencias, importar transaccionalmente y comparar totales del Excel con los importados (incluidos casos pendientes de conciliación), por comprobante, concepto, vehículo, chofer y día cuando aplique. Validar referencias, ausencia de duplicados, importes estimados/reales, facturas/pagos, liquidaciones, viajes, tarifas y mantenimiento. Verificar comportamiento de reejecución/idempotencia según diseño real del importador. Documentar exclusiones y sus motivos. No promover a producción sin aprobación expresa del usuario.

## 8. Instrucción de continuidad para Codex

Los pasos 3 y 4 están implementados con los límites de validación indicados arriba. Al continuar, leer AGENTS.md y contrastar este documento con el código. El paso 5 requiere revisar el importador conforme a las decisiones aprobadas; no avanzar automáticamente a migración histórica ni producción sin una nueva instrucción del usuario.


## Avance de noviembre tras integración

Revisión nueva: 158 viajes preliminares, 331 entregas, 1.367.000 galones y $34.275,00. Siete enlaces entre destinos requieren distancia/peajes; estados y conciliación pendientes. Detalles en el apartado de avance de MIGRACION_NOVIEMBRE_2026.md. Catálogos de ensayo consultados sin mutaciones; 9/9 unitarias aprobadas. No se cargó noviembre.

## Préstamos y compras · migración 085

En bases existentes, aplicar 085_prestamos_y_categorias.sql una sola vez. Las bases nuevas ya contienen estas estructuras en schema.sql. Los préstamos sin factura se registran en prestamo y devolucion_prestamo. El origen histórico único enlaza los movimientos PRESTAMO y PRESTAMO_RECIBIDO. Sin evidencia de devolución aparecen por verificar. La vista flujo_prestamo incluye los movimientos documentados por fecha, con los cheques emitidos en el registro de cheques. No sumar de nuevo el origen histórico en caja. Las cuentas de Mechita con factura conservan sus pagos y el período de sueldos en prestamo_mechita.

Para recuperar textos después de la carga histórica de 2026, ejecutar desde la raíz con PowerShell 7 y la base configurada en server/.env:

```powershell
./server/scripts/migracion/descripciones-facturas.ps1
./server/scripts/migracion/descripciones-facturas.ps1 -Aplicar
```

La primera ejecución simula y revierte. La segunda agrega solo textos faltantes a descripcion_factura_historica. Compara archivo, hoja, fila, importe y referencias disponibles en los libros locales de .local-migracion/2026. Los comprobantes agrupados utilizan la evidencia de costo_resolucion_legado. Las excepciones verificadas usan REGISTRO CHEQUES fila 30 para 181826 y GASTO MECHITA de abril I115 para IESS Arévalo. Para enero, usar exclusivamente el libro ENERO -2026-new.xlsm de Descargas (parámetro -Enero). Contrastar CHEQUES con REGISTRO CHEQUES, incluso si está oculta. Se actualizaron 11 textos y se recuperó PROV-SRI-959 en la fila 128 por proveedor, importe y cheque. La fila 126 del libro vigente es del IESS. Se conservan los textos cotejados en .local-migracion/2026/conciliacion-descripciones.json. Las facturas 181057 y 181827 corresponden a las quincenas de enero según REGISTRO CHEQUES, filas 23 y 31. Revisar por separado la discrepancia de agosto en 195628 antes de reclasificar.

## Consumo mensual de Mechita (087)

- Aplicar 087_consumo_mensual_mechita.sql después de 086. La tabla consumo_mechita vincula una factura vigente por mes. La anulación libera el mes y conserva el vínculo histórico.
- Los siete rubros de Costos y gastos del mes se financian por Mechita. Se computan una vez en el resultado del mes operativo. En caja se usan los pagos efectivos de proveedores y los movimientos de préstamos. Se excluye la parte de comprobantes que respalda costos operativos internos.
- Registrar en Facturas de proveedores con Mechita, categoría Consumo mensual y el mes financiado. El resumen compara el importe con IVA y los costos, muestra el saldo actual incluyendo pagos posteriores y conserva las diferencias sin ajustes automáticos.
- CHEQUES de ENERO -2026-new.xlsm, filas 38 y 39, respalda 180936 (septiembre de 2025) y 180938 (noviembre de 2025), pagadas en febrero de 2026. No deducir consumo por el texto diésel. Sueldos y Otros se mantienen aparte.
- En el ensayo local enero de 2026 conserva 7.533,71 pendientes de facturar, con desembolsos de 13.142,32 y flujo neto de 2.193,18. Los 0,25 de diferencia con el cuadro inferior de Excel no generan movimientos.

## Conciliación de abril de 2026 (088)

Aplicar 088_gasto_documento_origen.sql y, tras cargar los datos históricos, database/conciliar_abril_2026.sql. El esquema nuevo ya incluye la tabla. El script de abril conserva los documentos y pagos IESS anulados como origen de los gastos de 27,08 (ticket 1856) y 274,50 (RAB3947, cierre del 30 de abril). El cheque 885 se registra como pago único de SRI - ANT con referencia interna REF-CH-885-202604, sin factura fiscal. Los tres gastos por vehículo vinculados como directos se muestran aparte y siguen afectando al resultado.

El consumo de Mechita incluye anticipos pequeños sin cheque como el de enero. Las remuneraciones facturadas por Sueldos se gestionan aparte. En abril el consumo pendiente de facturar es 8.499,91 y las matrículas suman 645,34. El costo global es 9.145,25. Esta reclasificación se limita a los comprobantes verificados de abril.

El resumen mensual muestra únicamente los conceptos financiados por Mechita. En abril suman 8.499,91 y el resultado mensual sobre los ingresos facturados es 21.541,80. Las matrículas figuran en pagos a proveedores bajo SRI - ANT, cheque 885. El consolidado incluye los gastos directos en costos_globales sin volver a restar los pagos.

## IESS financiado por Mechita en mayo y junio

Tras importar ambos meses y conciliar abril, ejecutar database/conciliar_iess_mechita_2026.sql. Mayo incorpora 274,50 de Arévalo en RAB3947 al cierre, sin cheque. Quedan 8.383,11 frente a 8.383,13 en Excel (un centavo entre el detalle y F125 y otro en AAJ0810). Junio reclasifica 2006, 2045 y 78010 por 381,82 en total. No repetir 2045 en julio. Octubre ya incluye 2311. Revisar agosto I109 antes de imputar 538,90 porque H109 solo difiere en 11,50. No imputar diferencias sin respaldo.

## Conciliación de junio (089)

Aplicar 089_conciliacion_mechita.sql y ejecutar database/conciliar_junio_2026.sql tras importar junio, el ajuste de julio del 2038 y la conciliación del IESS. Los tickets 1982 y 2040 son flete y préstamo financiados por Mechita, sin salida directa de caja. El 2038 se reconoce el 29 de junio y mantiene los viajes de julio. Junio documentado 8.935,31. La diferencia provisional de 172,06 se registró en gastos al cierre y se muestra aparte hasta completar 9.107,37 pendientes de facturar. El consolidado incluye la diferencia y excluye el principal del préstamo. Julio queda en 6.832,65.


### Retornos históricos y consulta de costos de 2026

Tras la carga histórica y la conciliación de Mechita, se aplicó en la base local de ensayo database/corregir_retornos_periodos_2026.sql. Conserva auditoría de los datos originales. La segunda simulación encontró cero retornos pendientes. Entre febrero y noviembre se estimaron 1.392 regresos a la terminal de origen, incluidos 222 con trayecto inverso y uno vía Jipijapa con dos tramos inversos. Se conservaron precios, resoluciones, compras y documentos. Enero conserva sus trayectos. Castro queda solo el 6 de enero y Agapito añade el 22 de junio como período independiente ($34,51).

En junio el combustible estimado pasó de $2.406,19 a $4.372,09 frente a $5.324,65 adquiridos. La base generada es $5.245,52 más $60 de extras. Las dos quincenas suman $4.102,08 y se pagaron en julio. Los pagos colectivos se consultan por mes completo sin repartirlos entre conductores. Las compras sin placa quedan sin asignar. El importe adquirido no permite conocer el consumo físico. Se verificó la coincidencia del importe documentado con Resumen de enero a noviembre.

### Comprobantes de Arévalo y reserva de diciembre

Después de corregir retornos, se aplicó database/conciliar_arevalo_2026.sql en la base local de ensayo. El reparto histórico es estimado y fue autorizado por el usuario. El ticket 2091 (GASTO MECHITA de julio, fila 72) conserva $29 entre viático $12, peaje del viaje 3176 $12 y reparación del stop $5 para RAB3947. Julio mantiene $6.832,65 documentados.

El ticket 2453 (GASTO MECHITA de noviembre actualizado, fila 114) del 29/11 cubre del 30/11 al 05/12. Se asignaron $15 al viático 2920 del 30/11. Noviembre queda en $9.922,36 documentados. Al migrar diciembre, conciliar únicamente los $99 restantes en movimiento_financiero_historico con concepto DESEMBOLSO_PENDIENTE. Conservar la fecha del comprobante, descontar del saldo lo asignado y evitar importar otra vez los $114 o generar otra salida de caja.

### Continuidad de recorridos

Al elegir vehículo sin fecha se anticipa el último destino registrado. Al indicar la fecha, la última ubicación se obtiene del destino del último tramo del viaje registrado más reciente del vehículo hasta la fecha elegida. Si hay varios el mismo día, se usa el de mayor id. La salida se puede corregir en el formulario. Si la salida difiere del terminal de carga, el primer tramo cubre ese desplazamiento sin entrega y entra en kilómetros, combustible y peajes. Tarifas y viáticos se calculan desde el terminal de carga. Sin destino adicional, el vehículo queda en la última entrega. Los viajes ya guardados conservan su recorrido aunque cambie el anterior. Las ubicaciones históricas pueden incluir retornos estimados durante la migración.

### Conciliación de julio y revisión de agosto a noviembre de 2026

Se aplicó database/conciliar_julio_2026.sql en la base local de ensayo tras la carga de agosto. El flete 2047 ($130) se vincula al pago existente y $15 del 2089 se reconocen el 27/07 conservando el viático operativo del 01/08. Julio suma $6.977,65 documentados y $601,68 provisionales ($547,96 más $53,72 de Oficina), total pendiente de facturar $7.579,33. El IESS 2045 permanece exclusivamente en junio.

Revisión sin ajustes adicionales. Agosto queda en $7.421,50 tras el traslado de $15. Revisar los tickets 2123 y 2157 ($90 asignados a septiembre), el peaje 2137 ($6), el viático provisional de Ortega ($12) y el flete 2163 ($150 en Proveedores). Los subtotales de GASTO MECHITA omiten la fila 4 de agosto, las filas 4 y 145 de septiembre y las filas 83 a 157 de octubre. Para noviembre se utilizó 11-actualizado y se mantiene la reserva de $99 del comprobante 2453.

### Conciliación de agosto y septiembre de 2026

En ensayo se aplicaron 090_ajuste_conciliacion_mechita.sql y conciliar_agosto_septiembre_2026.sql tras la conciliación de julio. Los tickets 2123 y 2157 reconocen $90 en agosto conservando las asignaciones operativas de septiembre. El 2137 ($6) conserva la fecha original 23/09 en el respaldo. Por secuencia en GASTO MECHITA de agosto, fila 65, y coincidencia de la ruta con el viaje extra, se asignó provisionalmente al viaje 2210 del 23/08. El viático de Ortega del 25/08 conserva $12 estimados y $0 documentados. Agosto G112 suma $7.505,50 más $174,86 provisionales, total $7.680,36.

El flete 2163 ($150) queda financiado por Mechita, excluido de caja directa. Septiembre conserva $10.558,28 documentados. Por indicación del usuario se concilió con G162 mediante un ajuste provisional de −$2.215,70, total $8.342,58. La tabla ajuste_conciliacion_mechita afecta la conciliación, sin reducir el gasto operativo ni generar caja. Revisar cuando llegue la factura porque la plantilla repite valores de agosto.
