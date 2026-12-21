# Migración histórica por mes

## Reconstrucción desde las fuentes de enero a noviembre de 2026

Desde la raíz del repositorio, indique una base de ensayo nueva.

```powershell
node server/scripts/migracion/revision-enero-noviembre.js capecomsil_ensayo_enero_noviembre_nuevo
```

El lanzador usa los Excel, las decisiones confirmadas y los manifiestos locales de `.local-migracion`. Requiere el archivo `2026/identidades-referencias.json`, la corrección de julio `07/correccion-transp-336.json` y las decisiones documentales de `11-actualizado` para el cierre, los viáticos reclasificados y los préstamos Mechita. El inventario incluye también `plan-conciliacion-liquidaciones.json`. Los archivos contienen datos operativos y se mantienen fuera del repositorio. Los resultados y las copias de trabajo se guardan bajo `.local-migracion/revisiones/<base>/`.

El viaje adicional se identifica por su fila de origen. Las liquidaciones recuperan sus entregas por fecha, vehículo, chofer, producto e importe. En las coincidencias idénticas se usa el orden de la referencia de origen para distinguir las ocurrencias. El cierre de viáticos usa chofer y fecha. El de peajes usa la identidad del viaje. Los estados y los vínculos entre documentos se recrean mediante las decisiones de conciliación. El proceso es independiente de la base original y del respaldo una vez que están disponibles los manifiestos.

La opción `--continuar-abril` inicia mayo en un ensayo que ya completó el lanzador de enero a abril y carece de una carpeta de trabajo mensual. El lanzador completo crea una base nueva en cada ejecución.

El manifiesto local `11-actualizado/catalogos-al-corte.json` incorpora las correcciones documentadas de estaciones, retención y viáticos por trayecto. Al terminar, el lanzador coteja la hoja FACTURACION y guarda `COTEJO-FACTURACION-NOVIEMBRE.json` en la carpeta de revisión. El cotejo conserva el mes de emisión y el mes de servicio de las facturas y verifica los cobros y excedentes de las filas 132 a 149.

El cierre reproduce las conciliaciones de las facturas 179, 210, 217 y 256. También aplica el desglose de $18,00 y $1.050,00 de las facturas 207 y 210 contra el comprobante compartido. Para la factura 254 recupera la entrega `TRANSP!226` de San Jacinto en el viaje existente del 22 de septiembre, confirma la liquidación de septiembre por 4.000 galones y $72,00 y conserva el cobro importado.

La reconstrucción conserva el producto INDUSTRIAL de CADME CORP y reproduce las correcciones de sueldos, anticipo de enero, flete, peajes, viáticos y categorías. Incluye los viajes de referencia de los tres viáticos de los comprobantes 1626 y 1630. Las vigencias coincidentes con el cierre de noviembre quedan abiertas. Si falta una vigencia o difiere su valor, se crea una nueva a partir del instante de ejecución.

## Base limpia para revisar enero a abril de 2026

La reconstrucción completa la cobertura de peajes, viático diario histórico, modalidades de tarifa y configuración de remuneración desde enero de 2026. Conserva las filas y valores históricos ya utilizados. La última vigencia de cada ámbito queda abierta, incluidos los viáticos por ruta que mantienen su fecha de inicio de operación. Los siguientes lotes deben reutilizar la cobertura existente cuando coincidan los valores. El combustible y las tarifas de transporte conservan sus vigencias por período.

Desde la raíz del repositorio, con PostgreSQL activo, las dependencias de `server` instaladas y los parámetros de conexión en `server/.env`, ejecutar:

```powershell
node server/scripts/migracion/revision-enero-abril.js capecomsil_ensayo_enero_abril_revision
```

El usuario de PostgreSQL necesita permiso para crear bases y disponer de la extensión `btree_gist`. El comando exige un nombre de ensayo nuevo, crea el esquema con enero y añade febrero, el complemento de bancarización, marzo y abril. Usa los paquetes conciliados de `.local-migracion` y vuelve a ejecutar cada lote mensual para verificar que no inserta duplicados. Al terminar, cierra como **Sin costo** los peajes y viáticos importados que siguen pendientes. Los paquetes con las referencias de la nueva base y el informe `RESULTADO_REVISION.json` quedan en `.local-migracion/revisiones/<nombre-de-base>/`. Si una carga falla, el ensayo queda disponible para diagnóstico. Use un nombre nuevo para repetir la reconstrucción.

Para continuar con lotes posteriores a abril, añadir `--continuar`. El lanzador conserva la cobertura anual de peajes y viático diario y difiere la extensión de las modalidades de tarifa y de remuneración que puede solaparse con los períodos de los lotes siguientes.

Para revisar la base ya creada desde la aplicación, abra dos terminales. En la primera, desde `server`, seleccione su base y cree un usuario con el asistente interactivo si aún no existe. Inicie solo la API para evitar que las tareas programadas recalculen remuneraciones durante la revisión.

```powershell
$env:DB_NAME = 'capecomsil_ensayo_enero_abril_revision'
npm run crear-jefe
node -e "require('./src/app').listen(3001, '127.0.0.1')"
```

En la segunda terminal, desde `client`, configure el proxy de la API y arranque el frontend.

```powershell
$env:API_PROXY_TARGET = 'http://127.0.0.1:3001'
npm run dev
```

Abra [la aplicación local](http://localhost:5173) e inicie sesión con el usuario de revisión. Las variables de PowerShell se aplican a esas terminales.

Un motor común y un paquete revisado por período. Los originales, decisiones y resultados pertenecen al mes; el código no se copia por cada mes.

## Estructura

```text
server/scripts/migracion/
  preparar.js                  # Crea la carpeta y un manifiesto BORRADOR
  extraer-libro.py              # Evidencia tipada, sin macros ni recálculo
  aplicar-decisiones.py         # Exclusiones y equivalencias explícitas
  catalogos.js                  # Exportación SQL de solo lectura
  comparar-catalogos.py         # Candidatos, sin confirmación automática
  validar.js                   # Estructura, fuentes y controles
  importar.js                  # Simulación o carga transaccional en ensayo
  comun/
    paquete.js                 # Períodos, huellas y contrato
    referencias.js             # Identidad, confirmación y referencias tipadas
    viajes.js                  # Servicios/modelos operativos existentes
    movimientos.js             # Configuraciones, documentos, costos y pagos
    conciliacion.js            # Importes del paquete frente a SQL
    motor.js                   # Lotes, conservación y reejecución
  perfiles/enero-2026/          # Decisiones y lector original de enero

.local-migracion/
  catalogos/                   # Exportaciones para revisión
  2026/11/
    fuentes/                   # Copias exactas del libro original
    decisiones.json            # Decisiones confirmadas y huella de su fuente
    manifiesto.json            # Paquete mensual normalizado
    paquetes/                  # Extracciones y revisiones conservadas
    informes/                  # Un resultado por ejecución/base/huella
```

`.local-migracion` continúa fuera de Git. El código, documentación y pruebas sí se versionan. No borrar las carpetas anteriores de enero: contienen evidencia y los comandos de promoción antiguos todavía las referencian.

## Enero compatible

La reconstrucción de enero requiere ahora `DECISIONES_AGRUPACION.json` junto al paquete: valida su huella, cobertura completa de las uniones y las particiones confirmadas. No deduce viajes nuevos por capacidad. El ensayo reconstruido se corrigió el 4/12/2026: 144 viajes, 327 entregas; ver `docs/RECONSTRUCCION_ENERO.md`.

Para auditar la corrección puntual (solo admite el ensayo reconstruido), desde `server/`:

```powershell
node scripts/migracion/perfiles/enero-2026/corregir-agrupacion.js --base capecomsil_ensayo_enero_reconstruido --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --informe ../.local-migracion/enero-2026-anulados-costos/revision-separaciones.json
```

Simula y revierte por defecto; aplicar requiere `--aplicar --aprobar HUELLA` del informe revisado y una salida nueva. Si ese ensayo es también `DB_NAME`, se exige `--ensayo-configurado` (admitido asimismo por el importador para ese nombre exacto). No cambiar `.env` para eludir la comprobación. La corrección conserva la evidencia anterior en `importacion_decision`, no elimina entregas ni documentos ni cambia configuraciones. Si ya está aplicada, verifica las huellas y no escribe filas. Cambios posteriores en la base, incluidos nuevos meses, requieren revisión: no repetir esta herramienta como verificador mensual general. No sobrescribe informes existentes.

Los ocho scripts de enero ahora viven en `perfiles/enero-2026`. Sus ubicaciones anteriores son entradas compatibles; los comandos y los JSON anteriores siguen funcionando. Las decisiones de Santa Martha, Cadme, PCO0466 y exclusiones permanecen exclusivamente en ese perfil. No se generalizan a otro libro.

El importador antiguo valida una base exclusiva de enero. Después de agregar otros meses, no ejecutar su verificador global sobre la base acumulada: sus conteos son exclusivos de enero. El motor mensual conserva los registros anteriores al agregar meses, incluso si proceden del importador anterior y no tienen metadatos mensuales. Rechaza cargar de nuevo un mes con viajes ajenos al lote.

`promover-enero.js` sigue siendo una herramienta histórica de reemplazo completo, NO el flujo mensual. El nuevo importador no reemplaza, crea ni elimina bases. Solo admite una base de ensayo existente y distinta de `DB_NAME`. La promoción a producción sigue fuera de este procedimiento.

## Preparación de un mes

Comandos desde `server/` (sustituir `BASE_ENSAYO` por un nombre real `capecomsil_ensayo_*`):

```powershell
node scripts/migracion/preparar.js 2026-11
python scripts/migracion/extraer-libro.py "C:\ruta\NOVIEMBRE-2026.xlsm" --periodo 2026-11 --salida ../.local-migracion/2026/11
node scripts/migracion/catalogos.js --configurada ../.local-migracion/catalogos/revision.json
```

El lector Python requiere `openpyxl` para lectura. Usa fechas, números, textos y blancos tipados. Conserva fórmulas y sus resultados guardados, incluyendo errores y fórmulas sin caché. Nunca ejecuta macros, recalcula ni guarda el XLSM. La lectura de TRANS/TRANSP exige los encabezados conocidos; otro diseño requiere adaptar el lector. Las otras hojas se preservan como evidencia, sin asignarles automáticamente un mes financiero.

Una extracción NO es un paquete importable. `manifiesto.json` empieza en `BORRADOR`. Es necesario conciliar operaciones, estados, recorridos, documentos, pagos y exclusiones antes de cambiarlo a `REVISADO`. El nombre del archivo no prueba que todas sus hojas correspondan al período.

Las decisiones se vinculan a `fuente_sha256` y `periodo`. Cada exclusión indica fila, valores esperados y motivo; cada equivalencia conserva el valor original. Para aplicar y comparar:

```powershell
python scripts/migracion/aplicar-decisiones.py ../.local-migracion/2026/11/paquetes/extraccion-HUELLA ../.local-migracion/2026/11/decisiones.json
python scripts/migracion/comparar-catalogos.py ../.local-migracion/2026/11/paquetes/extraccion-HUELLA/TRANSPORTE_REVISADO.json ../.local-migracion/catalogos/revision.json ../.local-migracion/2026/11/paquetes/extraccion-HUELLA/COMPARACION_CATALOGOS.json
```

Estos comandos no sobrescriben resultados anteriores. Para otra revisión, conservar la anterior y utilizar otra carpeta. La comparación normaliza solo espacios y mayúsculas; no infiere identidades por parecido ni traduce nombres.

## Catálogos y vigencias

No cargar todos los choferes, vehículos, empresas y rutas cada mes. `referencias` contiene únicamente entidades necesarias, con clave de origen, tabla, ID, identidad comprobable y `confirmado_por`. Ejemplo:

```json
{
  "clave": "placa:ABC1234",
  "tabla": "vehiculo",
  "id": 7,
  "identidad": {"placa": "ABC1234", "capacidad_transporte": 10000},
  "confirmado_por": "Responsable que revisó la correspondencia"
}
```

No sustituir esta identidad por un ID aislado. Choferes requieren nombre, tipo de remuneración e inicio de trabajo; trayectos requieren extremos y kilómetros. `catalogos.js` devuelve la estructura exacta con confirmación pendiente. Revisar y crear previamente las altas realmente faltantes mediante el flujo de catálogos correspondiente. Los movimientos mensuales nunca crean automáticamente una placa o un chofer por encontrar un nombre desconocido.

Las siete configuraciones históricas se admiten como movimientos explícitos, con justificación e instantes civiles `vigente_desde` y `vigente_hasta`. Se limitan al mes y se aplican con las restricciones de vigencia intactas. Si ya hay cobertura válida, reutilizarla; no volver a insertarla. Ante solapamiento, detener la carga y revisar el historial, sin cerrar o alterar silenciosamente una configuración anterior.

## Contrato del paquete

Formato versión 1: `periodo`, `estado`, `fuentes`, `referencias`, `movimientos`, `decisiones`, `exclusiones`, `controles`.

- Cada fuente tiene `clave`, `archivo` relativo al manifiesto y `sha256`; se comprueban sus bytes antes de conectar.
- Cada movimiento tiene `clave`, `tipo`, `datos` y `fuente: {archivo: "clave_fuente", hoja: "TRANSP", fila: 4}`.
- Una relación se expresa como `{"ref":"clave"}`. No se admiten IDs desnudos en campos de relación. Las referencias pueden apuntar a catálogos confirmados, antecedentes confirmados o movimientos anteriores del mismo paquete.
- `controles.conteos` contiene cantidades por tipo; `controles.sumas` contiene `{tipo,campo,total}`. Todo tipo económico presente debe tener su suma. Obtener los controles del documento conciliado, no usar una copia del cálculo del importador como prueba independiente.
- Los controles se verifican contra el paquete y contra los registros SQL antes de confirmar la transacción. Los totales por tipo no deben sumarse indiscriminadamente: una factura, su resolución y su pago representan etapas distintas del mismo importe.

Ejemplo de viaje (los catálogos y vigencias deben estar preparados):

```json
{
  "clave": "TRANSP!4",
  "tipo": "viaje",
  "fuente": {"archivo": "libro", "hoja": "TRANSP", "fila": 4},
  "datos": {
    "fecha_inicio": "2026-11-01",
    "estado": "REGISTRADO",
    "vehiculo": {"ref": "placa:ABC1234"},
    "chofer": {"ref": "chofer:origen"},
    "tramos": [{"ref": "trayecto:ida"}, {"ref": "trayecto:vuelta"}],
    "detalles": [{"terminal": {"ref": "terminal:origen"}, "gasolinera": {"ref": "estacion:origen"}, "producto": {"ref": "producto:diesel"}, "galones": "10000"}],
    "transporte_esperado": "330.00"
  }
}
```

Los viajes crean costos automáticamente por los servicios existentes. No incluir esos estimados como gastos. Una entrega queda referenciada por `TRANSP!4/detalle/1`; su viático diario por `TRANSP!4/viatico`. Varios viajes del mismo chofer/día comparten el costo diario. Los anulados exigen motivo y decisión de conservar costos; kilometraje desconocido permanece nulo, sin combustible inventado.

| Tipo | Destino y control monetario |
|---|---|
| `viaje` | Viaje y derivados; `transporte_esperado` |
| `remuneracion_diaria` | Flujo diario para chofer/fecha, también días sin viaje cuando corresponde; `total_esperado` |
| `resolucion_costo` | Peaje por `id_viaje` o viático por `id_viatico_chofer`, evidencia histórica y documento; `importe_real` |
| `combustible_historico` | Desembolso sin carga física inventada; `monto` |
| `mantenimiento`, `pago_mantenimiento` | Correctivo y pago directo por separado; `monto` |
| `gasto` | Solo `clasificacion: "ADICIONAL"` y justificación; `monto` |
| `liquidacion` | Entregas explícitas, borrador o confirmación justificada, sin recargos inventados; `total_esperado` |
| `factura_liquidacion` | Factura normal vinculada a liquidaciones confirmadas; `valor_neto` |
| `documento_cliente`, `documento_proveedor` | Documento histórico sin asociación ficticia a entregas; `total` |
| `pago`, `pago_proveedor` | Pago demostrado, no inferido de la emisión de factura; `monto` |
| `movimiento_financiero_historico` | Préstamo o anticipo de sueldo documentado, separado de gastos y de pagos de proveedor; `monto` |

Los préstamos y los anticipos históricos requieren la migración 059. Registrar `fecha`, `concepto` (`PRESTAMO` o `ANTICIPO_SUELDO`), `beneficiario`, `monto` y `numero_cheque`. El movimiento conserva el desembolso y su fuente sin crear una factura ni modificar una remuneración. Se concilia como un tipo independiente en el informe mensual.

Los campos admitidos para movimientos simples están definidos en `comun/movimientos.js`; no acepta SQL, tablas ni columnas arbitrarias. Una resolución incluye `evidencias` cuyos montos deben sumar exactamente el real. Los peajes agrupados deben repartirse antes de la carga, con evidencia y conservación de centavos. El perfil de enero conserva su reparto aprobado.

Para un viático documentado en un día sin viajes, colocar la resolución después de los viajes del mes e indicar `datos.viatico_sin_viaje` con `chofer` (referencia) y `fecha`. El importador usa la configuración vigente, registra un estimado de cero y conserva el importe real con sus comprobantes. Para días con viajes, usar la referencia `/viatico` del viaje.

### Adicionales históricos de remuneración

Aplicar `database/migrations/058_remuneracion_adicional_historica.sql` en bases existentes. En el manifiesto, colocar un movimiento `remuneracion_diaria` por chofer y fecha después de sus viajes. Para un adicional documentado, indicar `datos.adicional_historico`, `datos.numero_comprobante` y `justificacion` junto con la fila de origen. `total_esperado` incluye la base y el adicional acreditado. El importe acreditado es el adicional completo del día y sustituye al que se calcularía por domingo o feriado. El recálculo conserva ese importe y usa el reparto habitual entre los viajes. Si existen varios comprobantes para el mismo chofer y fecha, conciliarlos en una sola decisión y conservar sus referencias en la justificación.

Para un pago de noviembre contra una factura de enero, incluir la factura como referencia confirmada por número, titular, fecha e importe. No recrearla ni cambiar su fecha. Si el antecedente no está migrado, conciliar la dependencia; el importador no inventa documentos o saldos iniciales.

Las fechas de transición de liquidaciones reconstruidas son de la reconstrucción, no fechas históricas acreditadas. Los tipos no representados o documentación insuficiente deben permanecer pendientes en la conciliación; no sustituirlos por gastos adicionales.

## Validación y carga

### Cierre de costos históricos

Ejecute el cierre después de importar los comprobantes de todos los meses que puedan resolver esos costos, incluidos pagos posteriores vinculados a viajes anteriores. Desde la raíz del repositorio, simule primero y luego aplique el intervalo:

```powershell
node server/scripts/migracion/cerrar-costos.js capecomsil_ensayo_enero_abril_revision 2026-01 2026-04 --simular
node server/scripts/migracion/cerrar-costos.js capecomsil_ensayo_enero_abril_revision 2026-01 2026-04
```

El intervalo incluye ambos meses completos. La tarea crea resoluciones históricas de $0 únicamente sobre peajes y viáticos importados todavía pendientes. Mantiene sus estimados y las resoluciones existentes. El informe JSON enumera cada costo cerrado. Repetir el comando no duplica resoluciones. La carga de un mes aislado deja este paso para después de la conciliación.

```powershell
node scripts/migracion/validar.js ../.local-migracion/2026/11/manifiesto.json
node scripts/migracion/importar.js --base BASE_ENSAYO --paquete ../.local-migracion/2026/11/manifiesto.json --simular
node scripts/migracion/importar.js --base BASE_ENSAYO --paquete ../.local-migracion/2026/11/manifiesto.json
# Repetir exactamente el mismo paquete:
node scripts/migracion/importar.js --base BASE_ENSAYO --paquete ../.local-migracion/2026/11/manifiesto.json
```

`validar.js` es una comprobación local; no certifica catálogos ni vigencias SQL. `--simular` ejecuta las mismas operaciones en ensayo y revierte las filas; las secuencias PostgreSQL pueden avanzar. Se usa el bloqueo transaccional del flujo operativo. Un error revierte todo el lote.

Una huella distinta para un período ya cargado se rechaza. Una repetición intacta verifica sus filas y no inserta nada. Si una fila importada fue editada o eliminada, informa que requiere revisión; no la restaura silenciosamente. Una carga nueva compara registros históricos antes/después y rechaza alteraciones. Las altas fuera de orden son válidas si sus referencias y vigencias existen.

## Verificación realizada el 3 de diciembre de 2026

- Enero real: dos importaciones en PostgreSQL temporal, $7.085,71 conciliados, cero incidencias y repetición sin inserciones; ensayo eliminado.
- Unitarias de costos de enero: 3/3 aprobadas.
- Pruebas mensuales: contrato, confirmación de catálogos y PostgreSQL enero → noviembre → febrero, pagos entre meses, simulación, rollback, paquete alterado, reejecución, costos de anulados y conservación: 3/3 aprobadas con datos sintéticos. Ensayo eliminado.
- No se ha ejecutado la carga real de noviembre ni modificado la base principal. El libro recibido está extraído y sus primeras decisiones están documentadas, pendiente de completar la conciliación.

Repetir las pruebas desde `server/`:

```powershell
node --test test/costos-enero-unit.test.js
node scripts/probar-ensayo.js test/migracion-mensual.test.js
node scripts/ensayar-importacion-costos.js ../.local-migracion/enero-2026-anulados-costos/importacion.json
```
