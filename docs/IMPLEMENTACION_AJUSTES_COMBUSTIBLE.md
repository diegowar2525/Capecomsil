# Edición y anulación de mediciones de combustible

## Aplicación (solo desarrollo)

1. Mantén una copia de seguridad de `capecomsil_render_local`.
2. Aplica `database/migrations/094_edicion_anulacion_ajustes_combustible.sql` a la **base local**, no a Render:

   ```powershell
   & 'C:\Program Files\PostgreSQL\19\bin\psql.exe' -X -v ON_ERROR_STOP=1 -U postgres -h localhost -d capecomsil_render_local -f '.\database\migrations\094_edicion_anulacion_ajustes_combustible.sql'
   ```

   Ejecutar desde la raíz de Capecomsil.
3. Reinicia el backend y el cliente. Verifica que el `.env` del backend apunte a `capecomsil_render_local`.
4. En Vehículos > Combustible > GQL0920 > Movimientos, pulsa Editar en el ajuste del 24/12/2026; cambia la fecha efectiva a 06/12/2026 y conserva 100 gal. La fecha original de registro se conserva.

## Seguridad y auditoría

- Solo usuarios con `configuraciones.editar` pueden editar/anular.
- La anulación es lógica (`anulado_en`, `anulado_por`); el registro permanece en la tabla, con variación cero, y no contribuye al saldo.
- Cada operación guarda una instantánea de valores anteriores y nuevos en `combustible_ajuste_auditoria`.
- La actualización, auditoría y recálculo se ejecutan en una única transacción con bloqueo.
- Las fechas efectivas se restringen al intervalo entre la apertura del tanque y el día actual en Ecuador.

## Pruebas manuales recomendadas

- Editar 24/12 -> 06/12 (100 gal), comprobar saldo actual y saldo antes de un viaje.
- Anular un ajuste, comprobar que permanece en historial y ya no influye en el saldo.
- Crear dos ajustes el mismo día, editar el primero y comprobar el resultado del segundo.
- Editar el nivel a cero y a capacidad máxima, probar rechazos por superar capacidad.
- Comprobar que un usuario sin `configuraciones.editar` recibe 403.
- Comprobar que `registrado_en` no cambia tras editar.

**Advertencia:** no se ejecutó la migración contra una instancia PostgreSQL ni se realizó el build del frontend en este entorno (dependencias del cliente no incluidas). Validar en la base local antes de desplegar.

## Aplicación en producción (Render, migración 094)

**Prerequisitos:** confirmar que la migración 093 ya está aplicada en producción; revisar que el commit a desplegar pasó GitHub Actions; coordinar una ventana sin escrituras. Ejecutar los comandos desde la **raíz del proyecto Capecomsil**, no desde `server` ni `docs`. La versión de PostgreSQL de Render es 18; las herramientas cliente instaladas pueden ser 19.

1. En PowerShell, configurar la conexión **externa** de Render mediante las variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y `PGPASSFILE` como indica `docs/DESPLIEGUE_RENDER.md`. Establecer `$env:PGSSLMODE = 'require'`. No publicar credenciales ni guardar la URL en Git. Confirmar el destino con `SELECT current_database(), current_user, inet_server_addr(), version();` antes de cualquier escritura.
2. Generar un respaldo completo de producción y verificar que no esté vacío. Ejemplo, suponiendo que ya están configuradas las variables `PG*`:

   ```powershell
   $pg = 'C:\Program Files\PostgreSQL\19\bin'
   $env:PGSSLMODE = 'require'
   & "$pg\pg_dump.exe" --no-password --format=custom --no-owner --no-acl --file='.local-migracion/render-antes-094.dump'
   if ($LASTEXITCODE -ne 0) { throw 'Falló el respaldo; detener despliegue' }
   if ((Get-Item '.local-migracion/render-antes-094.dump').Length -eq 0) { throw 'Respaldo vacío; detener despliegue' }
   ```

3. Restaurar ese respaldo en una **base aislada** de PostgreSQL 18 y ensayar allí la 094 y las verificaciones funcionales. No utilizar producción para pruebas destructivas.
4. Verificar que la 094 todavía no está aplicada. Las columnas `modificado_en`, `modificado_por`, `anulado_en`, `anulado_por` deben estar ausentes de `public.combustible_ajuste` y la tabla `public.combustible_ajuste_auditoria` debe estar ausente. Si aparecen parcialmente, detenerse e investigar; no ejecutar a ciegas.
5. En la ventana sin escrituras, ejecutar:

   ```powershell
   & "$pg\psql.exe" --no-password -X -v ON_ERROR_STOP=1 `
     -f '.\database\migrations\094_edicion_anulacion_ajustes_combustible.sql'
   if ($LASTEXITCODE -ne 0) { throw 'Falló migración 094; NO desplegar' }
   ```

   El archivo 094 ya contiene `BEGIN`/`COMMIT`; no duplicar la ejecución ni asumir que una migración parcialmente existente es segura por usar `IF NOT EXISTS`.
6. Verificar las cuatro columnas, la tabla de auditoría y la definición de `combustible_movimiento`, que debe excluir ajustes anulados (`a.anulado_en IS NULL`). Comprobar recuentos y saldos antes/después; la migración estructural no debe borrar registros históricos.
7. Instalar el registro con `database/migrations/000_registro_migraciones.sql` (si no existe) y registrar la versión 094 **solo tras las verificaciones**, siguiendo `docs/REGISTRO_MIGRACIONES.md`. No registrar 093 sin evidencia de que está aplicada.
8. Desplegar manualmente desde Render el commit que pasó CI; comprobar `/api/health`, acceso, listado de movimientos, edición y anulación de ajustes y recálculo de saldos. No crear ni modificar ajustes reales como prueba sin autorización.

**Recuperación:** ante un fallo, detener escrituras y diagnosticar. Si la transacción 094 falla antes de `COMMIT`, PostgreSQL revierte sus cambios. Si ya hubo escrituras posteriores, no restaurar un respaldo sobre producción sin conciliar esos movimientos; ensayar cualquier recuperación en una base separada.

## Hora exacta de abastecimiento y tanque lleno — migración 100

La pantalla de abastecimientos captura fecha y hora local de Ecuador. La migración `database/migrations/100_hora_y_tanque_lleno_combustible.sql` agrega el instante exacto y conserva la fecha operativa existente para facturas y recibos. Los registros previos se inicializan a las `00:00`, porque la hora no estaba almacenada. La migración `101_corregir_saldo_combustible_hasta.sql` inicializa el registro de ajuste usado por la función de saldo y corrige el error SQLSTATE `55000` en consultas ordinarias.

El saldo se reproduce cronológicamente. Una carga marcada como **Tanque lleno** fija el saldo en la capacidad del vehículo en el instante de esa carga; sus galones y monto comprados siguen siendo los valores reales del abastecimiento. Luego se descuentan los consumos de viajes y se agregan las cargas posteriores. Las marcas históricas de tanque lleno también empiezan a tener efecto al aplicar esta migración.

Aplicar la migración solo después de desplegar el backend y frontend compatibles, y seguir la ventana de mantenimiento, respaldo, verificación y registro de migraciones descritos arriba. No se ha aplicado a una base de datos en este cambio.
