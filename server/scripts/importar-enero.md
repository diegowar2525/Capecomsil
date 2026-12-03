# Capecomsil — Adaptación de importación histórica, enero 2026

## Actualización 057: instrucciones vigentes

El paquete y ensayo de 327 realizados quedan invalidados. Santa Martha conserva 9 anulados con costos y combustible pendiente (sin 62 km asignados). El importador y promotor exigen `arquitectura_anulacion_costos=57`.

Desde `server/`, importar dos veces exactamente el mismo paquete:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_anulados_costos --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --crear
```

Resultado esperado: 318 realizados, 9 anulados, $7.085,71 conciliados, cero incidencias de desembolsos y nueve combustibles de anulados pendientes. `promover-enero.js` apunta exclusivamente a ese ensayo y carpeta; no se ejecuta automáticamente y no se ha ejecutado en esta implementación. Las advertencias de reemplazo, respaldo y usuarios del apartado siguiente siguen aplicando, pero sus nombres de base/carpeta y conteos quedan sustituidos por este apartado.

## Procedimiento vigente: paquete final y promoción manual

Este apartado sustituye las rutas, cifras y restricciones obsoletas de la entrega v2 descrita más abajo. `promover-enero.js` se ejecuta manualmente después de importar y verificar el ensayo persistente, nunca al iniciar el servidor ni antes de importar.

Desde `server/`:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_final --datos ../.local-migracion/enero-2026-decisiones/importacion.json --crear
# Repetir exactamente para verificar idempotencia:
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_final --datos ../.local-migracion/enero-2026-decisiones/importacion.json --crear
# Solo comprobación, sin reemplazar:
node scripts/promover-enero.js
```

El informe debe pertenecer a esa base persistente, con cero incidencias y repetición sin inserciones. El informe generado por el ensayo temporal eliminado no sirve para promover. Se comprueban 327 viajes realizados, cero anulados, 1.109.000 galones, $25.592 de transporte, $7.085,71 de desembolsos, las sustituciones por PCO0466 y las tres exclusiones por $198.

Solo después de completar los controles pendientes, respaldar la base actual y detener la aplicación, el operador puede ejecutar explícitamente:

```powershell
node scripts/promover-enero.js --aplicar-reemplazo-autorizado
```

Este comando **elimina y reemplaza `capecomsildb`**; no fusiona datos, no crea respaldo ni conserva los usuarios actuales. La base importada tiene cero usuarios: después del reemplazo debe configurarse el acceso mediante el procedimiento existente de creación del primer jefe (`npm run crear-jefe`). El script conserva las comprobaciones de copia por tablas y secuencias antes y después del reemplazo. No se ha ejecutado la promoción como parte de esta actualización. Ayuda sin conexión: `node scripts/promover-enero.js --help`.

## Documentación de la entrega anterior (referencia histórica)

Base: Capecomsil (2).zip, esquema con migraciones 055 y 056. Fuente: ENERO -2026-new.xlsm, SHA-256 `9a9169396cd4f390a69cc5b7e69113cd03235cdfec65020e224d4735ed8bab3f`.

## Instalación

Extraer sobre la raíz del repositorio, previa copia de seguridad de los scripts. El ZIP contiene scripts de ensayo, no credenciales ni cambios al esquema o al frontend. Los archivos auditar-enero.py, liquidaciones-enero.js y ensayar-importacion-costos.js se incluyen sin modificaciones para facilitar la ejecución. No ejecutar promover-enero.js: el script preexistente apunta a un ensayo anterior y la promoción queda fuera del alcance de esta entrega.

Desde la raíz de Capecomsil (PowerShell), regenerar el paquete con el Excel original, si se desea:

```powershell
python server/scripts/preparar-importacion-enero.py "C:\ruta\ENERO -2026-new.xlsm" --salida .local-migracion/enero-2026-costos-v2
```

La carpeta incluida ya contiene el JSON generado del Excel real. No sustituirlo por el paquete anterior: el importador requiere version_importacion=2.

## Validar sin PostgreSQL

```powershell
cd server
node --test test/costos-enero-unit.test.js
node scripts/verificar-paquete-enero.js ../.local-migracion/enero-2026-costos-v2/importacion.json
```

Estas pruebas se ejecutaron en el entorno de preparación y pasaron. La simulación usa los costos estimados del paquete y un cliente simulado; no comprueba restricciones, vistas ni triggers reales.

## Ensayo real en PostgreSQL (pendiente de ejecutar)

Desde server, con dependencias instaladas y `.env` local válido:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_costos_v2 --datos ../.local-migracion/enero-2026-costos-v2/importacion.json --crear
```

Repetir exactamente el mismo comando para verificar idempotencia. Usar una base nueva si cambia el paquete. El importador rechaza el nombre DB_NAME de la aplicación y bases ajenas al lote. El esquema se crea a partir del schema.sql del proyecto. Revisar RESULTADO_IMPORTACION.json. El ensayo es persistente; no modifica la base de la aplicación. Alternativamente, ensayar-importacion-costos.js ejecuta dos importaciones en una base temporal y la elimina al terminar, conservando su informe.

## Cambios y decisiones

- Actualizar modalidad inicial creada por trigger en lugar de duplicarla. Vigencias históricas limitadas a enero. La fecha final inclusiva se convierte a instante del 1 de febrero mediante el trigger de 055.
- No inventar año de fabricación. Mantener las demás decisiones de los scripts previos sobre marcas, recorridos, remuneración, liquidaciones y documentos.
- COMIDA se suma a viáticos; MULTA y MULTAS se registran como gastos adicionales. Las compras identificadas se mantienen como gastos adicionales. ARCH, FLETE y VERIPET quedan pendientes de clasificación expresa.
- Repartir peajes entre viajes registrados del chofer, placa y días de cobertura con estimado positivo; resto mayor y desempate por ID. Si la base es cero o no hay viajes, conservar incidencia. No inventar viajes ni marcar sin costo.
- Un viático documentado sin viaje conserva su resolución histórica y un estimado cero, sin crear viaje ficticio ni asignación a costo_viaje.
- Agrupar por componentes conexos de comprobantes y costos, pues solo puede existir una resolución vigente por costo. Un documento sintético bajo Mechita por componente; un pago por comprobante por su porción conciliada; conservar evidencia de cada asignación. No es una factura fiscal original. Los comprobantes parcialmente pendientes quedan trazados con su monto original en observación e incidencias.
- Diésel en combustible_desembolso_historico, sin abastecimientos ficticios. Arreglos y vulcanizadoras en mantenimiento y pago_mantenimiento_directo. Fecha de registro de mantenimiento basada en la fecha del desembolso disponible (no implica certificar fecha real del trabajo); conservar texto íntegro de observación. No crear inventario ficticio.
- Trazabilidad de exclusiones de sueldos y anticipos y conciliación por fila de origen, resolución y documento. Se exige total histórico de $7.283,71, incluyendo incidencias.
- Los scripts de auditoría originales leen valores almacenados en el XLSM; no recalculan fórmulas. Las decisiones anteriores sobre fechas y correcciones se mantienen.

## Resultado de simulación

318 viajes realizados, 9 anulados, 1.085.000 galones y $25.592,00 de transporte. 91 desembolsos fuente por $7.533,71; 3 excluidos por $250,00. 88 desembolsos por $7.283,71: $6.731,71 conciliados y $552,00 pendientes. 29 desembolsos históricos de combustible ($4.679,62), 9 mantenimientos/pagos directos ($793,80), 6 gastos adicionales ($176,29), 93 resoluciones ($1.082,00) y 36 documentos históricos reconstruidos. 20 incidencias parciales o completas (17 de peaje por $242,00 y 3 de clasificación por $310,00). Ver INCIDENCIAS_COSTOS.csv y SIMULACION_COSTOS.json.

No se ejecutó PostgreSQL en este entorno. No se modificó ninguna base real ni se autorizó la promoción. El estado promovible debe permanecer falso mientras existan incidencias. Los resultados son preliminares hasta superar el ensayo SQL real y confirmar las decisiones pendientes.
