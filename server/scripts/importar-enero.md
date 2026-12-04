# Guía práctica — migrar enero de 2026 y agregar otros meses

Actualizada el 4 de diciembre de 2026. Todos los comandos se ejecutan en PowerShell desde la carpeta `server/` del proyecto.

## Antes de empezar: abrir PowerShell en `server`

**Sí: todos los comandos de esta guía se ejecutan desde `server`, no desde la raíz del proyecto ni desde `server/scripts`.**

Abre PowerShell y ejecuta este comando. Funciona independientemente de la carpeta en la que estés:

```powershell
Set-Location -LiteralPath 'C:\Users\Damián\Downloads\Proyecto\Capecomsil\server'
Get-Location
```

El resultado de `Get-Location` debe ser:

```text
C:\Users\Damián\Downloads\Proyecto\Capecomsil\server
```

A partir de ahí, copia los comandos del apartado que corresponda **en esa misma terminal, sin cambiar de carpeta**. Si abres otra terminal, repite el comando `Set-Location`.

Las rutas de los ejemplos se interpretan desde esa carpeta:

| Ruta del comando | Ubicación real |
|---|---|
| `scripts/importar-enero.js` | `Capecomsil\server\scripts\importar-enero.js` |
| `scripts/migracion/importar.js` | `Capecomsil\server\scripts\migracion\importar.js` |
| `../.local-migracion/` | `Capecomsil\.local-migracion\` (el `..` sube desde `server` a la raíz del proyecto) |

No hace falta entrar en la carpeta del script ni en la de los archivos JSON.

## 1. Elegir el procedimiento

| Situación | Qué hacer |
|---|---|
| Usar el ensayo de enero que ya corregimos | Ir al apartado 3. No volver a crear la base ni aplicar las separaciones. |
| Cargar enero desde cero en otro ensayo | Seguir el apartado 2. |
| Agregar noviembre u otro mes | Seguir el apartado 5, cuando su paquete esté preparado y revisado. |

Se necesita PostgreSQL accesible, las dependencias de `server/` instaladas y la conexión configurada en `server/.env` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`). La cuenta necesita permiso para crear bases solo si se utilizará `--crear`.

Estos procedimientos trabajan en ensayo. No ejecutan una promoción a producción. No usar `promover-enero.js` para agregar meses: ese script antiguo reemplaza una base completa.

## 2. Cargar enero desde cero

### Preparar los archivos

El paquete aprobado está en:

```text
.local-migracion/enero-2026-anulados-costos/
  importacion.json
  DECISIONES_AGRUPACION.json
```

Ambos archivos son necesarios y deben permanecer juntos. Las decisiones están vinculadas a la huella del paquete; no regenerar el JSON directamente desde el Excel para esta carga, porque se perderían las correcciones revisadas.

Para conservar los informes del ensayo existente, copiar ambos archivos a una carpeta nueva. Este ejemplo utiliza `enero-2026-nuevo-ensayo`; elegir otro nombre si ya existe:

```powershell
New-Item -ItemType Directory ../.local-migracion/enero-2026-nuevo-ensayo
Copy-Item ../.local-migracion/enero-2026-anulados-costos/importacion.json ../.local-migracion/enero-2026-nuevo-ensayo/
Copy-Item ../.local-migracion/enero-2026-anulados-costos/DECISIONES_AGRUPACION.json ../.local-migracion/enero-2026-nuevo-ensayo/
```

### Importar

Elegir un nombre nuevo con el prefijo `capecomsil_ensayo_enero_`, distinto de `DB_NAME`. El siguiente comando crea la base y carga enero con las agrupaciones confirmadas:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_nuevo --datos ../.local-migracion/enero-2026-nuevo-ensayo/importacion.json --crear --reconstruir
```

**Mantener `--reconstruir`:** hace que el importador use los viajes físicos confirmados. Omitirlo activa el modo antiguo de un viaje por fila.

### Repetir para comprobar que no duplica

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_nuevo --datos ../.local-migracion/enero-2026-nuevo-ensayo/importacion.json --reconstruir
```

Revisar `RESULTADO_RECONSTRUCCION.json` en la misma carpeta del paquete. Debe indicar `repeticion_sin_inserciones: true`, cero incidencias y los controles del apartado 4. El informe se actualiza en cada ejecución.

El importador crea el esquema si la base está vacía. Si encuentra datos ajenos o una huella de lote distinta, se detiene; no vaciar ni reemplazar esa base para forzar la carga.

## 3. Usar el ensayo existente de enero

La base **`capecomsil_ensayo_enero_reconstruido` ya está corregida y conciliada**. Se aplicaron las dos separaciones confirmadas y se comprobó la reejecución sin duplicados.

Mientras contenga únicamente enero, se puede repetir la verificación del importador:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_reconstruido --ensayo-configurado --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --reconstruir
```

`--ensayo-configurado` permite verificar este ensayo concreto aunque también esté seleccionado en `DB_NAME`. No habilita otras bases ni producción.

**Después de agregar otros meses, dejar de ejecutar el importador de enero sobre esa base:** sus controles son exclusivos de enero. Utilizar entonces el importador mensual del apartado 5.

La corrección puntual ya aplicada se documenta en [Reconstrucción de enero](../../docs/RECONSTRUCCION_ENERO.md). No es un paso necesario para una carga nueva: el importador actualizado ya utiliza las separaciones correctas.

## 4. Resultado esperado de enero

| Control | Resultado |
|---|---:|
| Viajes registrados | 135 |
| Viajes anulados | 9 |
| Total de viajes físicos | 144 |
| Entregas registradas / anuladas | 318 / 9 |
| Total de entregas | 327 |
| Galones de entregas registradas | 1.085.000 |
| Galones de entregas anuladas | 24.000 |
| Transporte | $25.592,00 |
| Desembolsos históricos conciliados | $7.085,71 |
| Incidencias de costos | 0 |
| Combustible estimado de recorridos | $6.727,58 |
| Desembolsos históricos de combustible | $4.679,62 |

Los nueve viajes anulados de Santa Martha conservan sus costos, sin estimación de combustible. El combustible estimado y las compras históricas son conceptos distintos: no deben igualarse ni sumarse como un mismo gasto. Los viáticos y remuneraciones son diarios por chofer, aunque ese día tenga varios viajes.

En `RESULTADO_RECONSTRUCCION.json`, `viajes[].cantidad` cuenta **entregas** y `viajes[].viajes_fisicos` cuenta **viajes**. Los importes detallados de combustible antes/después están también en `RESULTADO_SEPARACIONES_20261204.json` del paquete original.

**Comprobado:** corrección del ensayo existente, conciliación integral, reejecución de la corrección y del importador sin inserciones, y siete pruebas unitarias. La carga desde cero con el último ajuste todavía no se ha ejecutado; debe pasar los mismos controles antes de aceptarse.

## 5. Agregar noviembre y los meses posteriores

El motor mensual ya existe y añade datos a un ensayo acumulado. Cada mes necesita su propio paquete conciliado; no basta con cambiar el nombre del Excel. **Noviembre todavía no está listo para importar.**

### Preparar el mes

Solo si la carpeta mensual aún no tiene manifiesto, crear el borrador. Ejemplo para febrero:

```powershell
node scripts/migracion/preparar.js 2026-02
```

Antes de cargar, preparar y revisar:

1. El Excel original conservado sin modificar y su extracción.
2. Los viajes físicos y sus entregas, con confirmación de los casos ambiguos.
3. Los catálogos, recorridos, tarifas y configuraciones históricas faltantes, sin duplicados ni vigencias solapadas.
4. Los costos, documentos, liquidaciones y pagos, incluidas sus referencias a meses anteriores.
5. `manifiesto.json` completo, con controles económicos independientes y estado `REVISADO`.

La extracción y la preparación del manifiesto se describen en [el procedimiento técnico mensual](migracion/README.md). Cambiar el estado a `REVISADO` por sí solo no completa la conciliación. Reutilizar el motor común; las decisiones particulares quedan en el paquete o perfil del mes.

### Validar, simular, importar y repetir

Ejemplo para noviembre, **solo cuando su manifiesto esté revisado**. Sustituir `BASE_ENSAYO_ACUMULADO` por la base de ensayo existente que contiene enero:

```powershell
node scripts/migracion/validar.js ../.local-migracion/2026/11/manifiesto.json
node scripts/migracion/importar.js --base BASE_ENSAYO_ACUMULADO --paquete ../.local-migracion/2026/11/manifiesto.json --simular
node scripts/migracion/importar.js --base BASE_ENSAYO_ACUMULADO --paquete ../.local-migracion/2026/11/manifiesto.json
node scripts/migracion/importar.js --base BASE_ENSAYO_ACUMULADO --paquete ../.local-migracion/2026/11/manifiesto.json
```

Ejecutar cada comando únicamente si el anterior terminó correctamente. La simulación revierte las filas; las secuencias pueden avanzar. La segunda importación debe indicar `repeticion_sin_inserciones: true`.

El motor mensual exige una base existente con prefijo `capecomsil_ensayo_`, distinta de `DB_NAME`; **no admite `--ensayo-configurado`**. Actualmente el ensayo reconstruido también está seleccionado en la aplicación. Antes de agregar un mes hay que preparar una copia de ensayo separada o revisar la configuración y el destino con el responsable; no cambiar `.env` únicamente para saltarse esta protección.

Los informes se guardan en `.local-migracion/AAAA/MM/informes/`; la consola muestra el archivo de cada ejecución. Comprobar los totales del mes, la ausencia de incidencias y la conservación de los datos anteriores. Una modificación posterior de un paquete ya cargado requiere una corrección revisada, no otra importación con distinto contenido.

Para otros meses se conserva el procedimiento y se cambia la ruta del paquete. No se recrea enero ni se reemplaza la base acumulada.

## 6. Si aparece un error

| Mensaje o situación | Acción |
|---|---|
| Falta `DECISIONES_AGRUPACION.json` | Colocarlo junto al `importacion.json` aprobado. |
| Las decisiones pertenecen a otro paquete o el paquete cambió | Revisar los archivos y sus huellas; no editar la huella para forzar la carga. |
| Base configurada bloqueada | Comprobar el destino. La excepción del apartado 3 solo corresponde al ensayo concreto de enero. |
| Manifiesto BORRADOR, referencia faltante o vigencia incompatible | Completar la revisión del mes antes de importar. |
| Diferencias en totales o cambios en registros anteriores | Conservar el informe y resolver la causa antes de repetir la carga. |

Estado y decisiones vigentes: [Contexto de migración](../../docs/CONTEXTO_MIGRACION.md). Preparación de noviembre: [Migración de noviembre](../../docs/MIGRACION_NOVIEMBRE_2026.md).
