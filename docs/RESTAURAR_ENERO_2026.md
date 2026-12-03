# Capecomsil — Restaurar la migración de enero de 2026

Guía para una instalación local desde cero o para reemplazar una base de datos de prueba alterada. Utiliza el esquema definitivo consolidado (arquitectura 057) y el paquete conciliado de enero. No carga datos ficticios de `seed.sql`.

> **Advertencia:** la promoción reemplaza completamente `capecomsildb`, incluidos usuarios, cambios posteriores a enero, configuraciones nuevas y registros creados durante pruebas. No fusiona datos ni crea respaldos automáticamente. Si hay información que debas conservar, respáldala antes. No se eliminan aquí archivos externos de Cloudflare R2.

## 1. Requisitos

- PostgreSQL local en ejecución (la instalación comprobada usa PostgreSQL 18).
- Node.js y dependencias del backend instaladas (`npm ci` desde `server`, si hace falta).
- El archivo `database/schema.sql` definitivo con las correcciones de secuencias y las 150 pruebas superadas.
- La carpeta `.local-migracion/enero-2026-anulados-costos/` y su `importacion.json` original. Conservar también los informes y decisiones históricas.
- El usuario de PostgreSQL debe poder crear bases, clonar la base de ensayo y reemplazar la base destino.
- Cerrar el backend y desconectar Query Tool u otras sesiones de las bases que se vayan a renombrar o reemplazar.

Desde PowerShell, en la raíz del proyecto:

```powershell
cd server
Remove-Item Env:DB_NAME -ErrorAction SilentlyContinue
```

Revisa `server/.env` (no compartas sus credenciales):

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_NAME=capecomsildb
DB_USER=postgres
DB_PASSWORD=TU_CONTRASEÑA
```

Comprueba que no tengas variables de entorno de PowerShell que sobrescriban la configuración del .env. El promotor exige el nombre `capecomsildb` y un servidor local.

## 2. Preparar la base destino

Abre pgAdmin, conéctate a la base administrativa `postgres` (no a la base que vas a restaurar). Ejecuta esta consulta:

```sql
SELECT datname FROM pg_database
WHERE datname IN (
    'capecomsildb',
    'capecomsil_ensayo_enero_20261202_anulados_costos',
    'capecomsil_carga_enero_20261202_anulados_costos'
);
```

### Caso A: no existe capecomsildb

Ejecuta desde `postgres`:

```sql
CREATE DATABASE capecomsildb;
```

Debe existir porque el script de promoción comprueba y clona la base de ensayo antes de reemplazar el destino. No ejecutes `schema.sql` ni `seed.sql` manualmente en este destino vacío.

### Caso B: capecomsildb existe y está vacía

Déjala tal como está. No es necesario eliminarla ni inicializarla.

### Caso C: capecomsildb contiene datos que deseas restaurar

Primero, crea un respaldo de la base desde pgAdmin: clic derecho en `capecomsildb` → Backup → formato Custom → guarda un archivo .backup en una ubicación segura fuera del proyecto. Comprueba que termine correctamente y conserva ese archivo. Puedes mantener la base actual hasta la promoción; no hace falta borrarla manualmente.

Como alternativa, puedes renombrarla antes de crear un destino vacío, conservándola como copia local (elige un nombre único; ejecuta cada instrucción por separado desde postgres, con las conexiones cerradas):

```sql
ALTER DATABASE capecomsildb RENAME TO capecomsildb_respaldo_antes_enero;
```

```sql
CREATE DATABASE capecomsildb;
```

No realices el renombrado si el nombre de respaldo ya existe. Un respaldo en el mismo servidor no sustituye una copia externa si necesitas proteger los datos ante fallos del servidor.

## 3. Preparar un ensayo limpio

El promotor tiene nombres fijos. La base de origen debe ser `capecomsil_ensayo_enero_20261202_anulados_costos`. Si ya existe, puede contener datos modificados; para garantizar una restauración limpia, ciérrala y renómbrala a un nombre único desde postgres:

```sql
ALTER DATABASE capecomsil_ensayo_enero_20261202_anulados_costos
RENAME TO capecomsil_ensayo_enero_respaldo_anterior;
```

Ejecuta esto solo si la base de ensayo existe y el nombre de respaldo está libre. Si no existe, omite este paso.

Si aparece la base temporal `capecomsil_carga_enero_20261202_anulados_costos`, corresponde a una promoción anterior incompleta o a otro ensayo. No la borres a ciegas: revisa su contenido y el estado del destino antes de continuar. El promotor rechaza una base temporal preexistente.

## 4. Importar enero

Desde `server`, ejecuta:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_anulados_costos --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --crear
```

El importador crea la base de ensayo y aplica el esquema definitivo. Importa los catálogos, viajes, costos, documentos, cobros y liquidaciones históricas.

Una vez termine correctamente, repite EXACTAMENTE el mismo comando:

```powershell
node scripts/importar-enero.js --base capecomsil_ensayo_enero_20261202_anulados_costos --datos ../.local-migracion/enero-2026-anulados-costos/importacion.json --crear
```

Esto comprueba la idempotencia: la segunda ejecución no debe insertar registros adicionales.

El informe se actualiza en `.local-migracion/enero-2026-anulados-costos/RESULTADO_IMPORTACION.json`. El informe de la primera promoción puede conservarse previamente como evidencia, fuera de la carpeta activa.

Desde PowerShell:

```powershell
$r = Get-Content ../.local-migracion/enero-2026-anulados-costos/RESULTADO_IMPORTACION.json -Raw | ConvertFrom-Json
$r | Select-Object base, arquitectura_costos, arquitectura_anulacion_costos, promovible, repeticion_sin_inserciones
$r.viajes
$r.incidencias_costos.Count
$r.combustible_pendiente_estimacion.Count
```

Resultados esperados:

| Concepto | Valor |
|---|---:|
| Viajes realizados | 318 |
| Viajes anulados con costos | 9 |
| Galones de viajes realizados | 1.085.000 |
| Ingresos por transporte | $25.592,00 |
| Desembolsos conciliados | $7.085,71 |
| Remuneraciones históricas | $6.039,25 |
| Liquidaciones | 12 |
| Gastos adicionales | 8 |
| Resoluciones de costos | 102 |
| Incidencias de costos | 0 |
| Combustible pendiente de estimación (Santa Martha) | 9 |
| Repetición sin inserciones | true |
| Promovible | true |

Los nueve viajes anulados conservan los costos incurridos; su kilometraje efectivo no se inventa. No confundas esos nueve combustibles pendientes de estimar con incidencias de la importación. Las versiones anteriores del paquete de enero no deben utilizarse.

## 5. Precomprobación y promoción

Con el backend detenido, ejecuta:

```powershell
node scripts/promover-enero.js
```

Este comando verifica el origen, el informe, los conteos y la conciliación sin reemplazar la base destino.

Si falla, detente y corrige el error antes de continuar. Si pasa, confirma que el respaldo del destino está disponible y que realmente quieres reemplazar toda su información. Solo entonces ejecuta:

```powershell
node scripts/promover-enero.js --aplicar-reemplazo-autorizado
```

El script genera una copia independiente del ensayo, comprueba que coincida, elimina el destino y renombra la copia como `capecomsildb`. Debe indicar `completado: true` y escribir `RESULTADO_REEMPLAZO.json` en la carpeta del paquete.

Si falla durante la promoción, no repitas a ciegas: comprueba si existe el destino, si quedó la copia temporal y el informe. Conserva el ensayo y el respaldo.

## 6. Crear nuevamente el usuario administrador

La base promovida contiene cero usuarios. Desde server, en una terminal interactiva:

```powershell
npm run crear-jefe
```

Introduce nombre de usuario, nombre personal y contraseña cuando lo solicite. No se recuperan los usuarios anteriores; deben crearse de nuevo si son necesarios.

## 7. Iniciar Capecomsil

Desde server:

```powershell
npm run dev
```

En otra terminal, desde la raíz del proyecto:

```powershell
cd client
npm run dev
```

Inicia sesión con el jefe recién creado. Revisa los viajes de enero, costos operativos, liquidaciones, facturas y pagos. Los peajes con importe estimado de cero y sin resolución vigente se muestran automáticamente como Sin costo según la lógica actual del backend.

## 8. Conservación y recuperación

- Conserva `database/schema.sql`, `database/schema.historico.sql`, `database/migrations/`, el paquete definitivo y sus informes.
- No necesitas ejecutar las migraciones 001–057 por separado: el esquema consolidado ya representa su resultado.
- Mantén la base de ensayo sin cambios mientras quieras repetir o comprobar la promoción.
- Si necesitas restaurar lo que había antes de enero, utiliza el respaldo Custom de pgAdmin sobre una base nueva o recupera la base que renombraste; no sobrescribas la base actual sin comprobar cuál quieres conservar.
- No ejecutes la promoción contra un servidor de producción. Este procedimiento está diseñado para el entorno local.
