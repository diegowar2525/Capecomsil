# Recibos de Mechita y vigencias históricas

## Antes de producción

1. Esperar autorización expresa. Comprobar la base de destino y la versión de PostgreSQL. La base debe tener las migraciones hasta la 090. Ejecutar database/revision_091.sql en modo de lectura y guardar los resultados.
2. Generar un respaldo actual de producción y ensayar la restauración en una base aislada PostgreSQL 18. Probar allí la migración y el nuevo servidor. Mantener los usuarios, pagos y datos de producción. La base local es de ensayo.
3. Revisar con el responsable las facturas individuales detectadas. La 091 crea la estructura inicial. La 092 conserva los documentos pagados y anulados y reconstruye los respaldos de cada movimiento. Solo reclasifica los abastecimientos del 01/12/2026 con comprobantes 37370 por 188,71 y 37371 por 76,58 si se cumplen todas las comprobaciones del script. Guarda el vínculo anterior en reclasificacion_abastecimiento_mechita y anula el documento interno de proveedor. Si hubo pagos posteriores u otra discrepancia, revisar manualmente antes del cierre. No se anula ningún documento fiscal externo.

## Aplicación

Coordinar una ventana sin escrituras y detener los procesos automáticos durante el cambio. Usar la conexión segura de producción en la sesión de psql. Desde la raíz del proyecto, ejecutar en esa sesión:

```sql
\set ON_ERROR_STOP on
\i database/revision_091.sql
\i database/migrations/091_recibos_mechita_vigencias.sql
\i database/migrations/092_recibos_mechita_integral.sql
\i database/revision_091.sql
\i database/revision_092.sql
```

Cada migración tiene su propia transacción. Ejecutarlas una sola vez y en orden. Si la 091 ya está instalada y falta la 092, omitir únicamente la 091. Antes de ejecutar la 092, verificar que se han importado los meses históricos y aplicado las conciliaciones hasta noviembre. El esquema para instalaciones nuevas ya incluye las estructuras, pero no ejecuta la conversión de datos. Si falla antes del COMMIT, ejecutar ROLLBACK y revisar el error. Verificar igualdad de recuentos de viajes, facturas y pagos, costos, flujo de caja y consumo mensual antes y después. El saldo por pagar puede bajar hasta 265,29 por la reclasificación de 37370 y 37371. Contrastar los movimientos posteriores al respaldo local con la base de producción. Los números de ensayo no son cantidades exigidas en producción. Desplegar después el cliente y el servidor del mismo commit, comprobar /api/health, acceso, resumen y consulta de trayectos. Reactivar las tareas automáticas con su configuración anterior. Ante una incidencia, suspender escrituras. La 092 carga recibos históricos. Después de su COMMIT, conservar los registros y corregir hacia adelante. Si es imprescindible una restauración, comprobar que no hubo escrituras posteriores y restaurar primero en otra instancia. Evitar restauraciones que sobrescriban movimientos posteriores.

## Uso

En Trayectos, registrar la ruta con kilómetros confirmados si falta. Abrir su detalle como jefe y usar «Completar vigencia histórica» en el sentido correcto. El peaje admite cero si se confirmó la ausencia de cobro. El viático corresponde al sentido terminal a gasolinera. El inicio se interpreta en hora de Ecuador y la siguiente vigencia delimita el fin exclusivo. Reabrir el formulario del viaje.

En costos, seleccionar Recibo de Mechita y agrupar únicamente líneas del mismo comprobante. En combustible y gastos adicionales marcar la opción de recibo e indicar el número. La fecha y el número identifican el recibo. El mes de consumo corresponde a la fecha operativa de cada línea. Revisar el desglose en Resumen. Registrar la factura de consumo mensual en Proveedores y su pago cuando se efectúe.

En Resumen → Recibos de Mechita se pueden registrar anticipos y vincular comprobantes a gastos sin número o extras ya calculados. Las líneas sin respaldo siguen en el total. La remuneración base queda fuera. Registrar los fletes en Pagos a proveedores y los préstamos otorgados en Préstamos con la opción de financiación marcada. La salida de caja del importe financiado corresponde al pago mensual. Para mantenimiento, elegir Sin factura y marcar Recibo de Mechita al crear el trabajo. Un trabajo con recibo se corrige mediante anulación y nuevo registro.

Los ajustes provisionales de conciliación no son recibos. Revisar las líneas con importe modificado, las referencias dudosas y los pendientes sin comprobante. El ticket 2453 solo tiene 15 asignados a noviembre. Conservar los 99 restantes para la conciliación de diciembre.

## Ajuste de viáticos desde el 1 de diciembre de 2026

Durante la ventana de despliegue, con la conexión de destino configurada en el entorno del servidor, ejecutar `node scripts/ajustar-viaticos-diciembre-2026.js` desde `server`. El ensayo revierte la transacción. Revisar los importes y, con autorización para producción, repetir con `--aplicar`.

El ajuste conserva las referencias existentes de las tarifas y agrega los intervalos iniciales que faltan. Recalcula los viáticos diarios pendientes afectados por el cambio de vigencia. Los registros con resolución se conservan.

El ensayo sobre el respaldo de Render en PostgreSQL 18.7 calculó $0,00 para Guerrero, $15,00 para Pérez y $12,00 para Vicuña. Por decisión posterior, conservar el viático 2937 de Ortega con su estimado de $12,00 pendiente de resolución hasta que el cliente confirme la tarifa de Manta a Jipijapa.

## Ensayo local en PostgreSQL 18.7

Se verificaron las 105 tablas del respaldo 090 y se aplicaron 091 y 092. Quedaron 1151 recibos con 1543 líneas. Al aplicar 092 sobre la copia local con 091 quedaron 1152 recibos con 1544 líneas y una reclasificación. En ambas copias se conservaron los totales de los 12 meses y quedaron cinco pendientes sin comprobante.

Pasaron las 11 pruebas seleccionadas con ICU es-EC. En la configuración C, mantenimiento aceptó un duplicado con distinta capitalización de una vocal acentuada. Antes de migrar, verificar en Render que SELECT lower('INSPECCIÓN') = lower('Inspección') AS coincide devuelve true. Si falla, revisar la comparación del catálogo. Tomar un respaldo actualizado y comparar los importes con los datos de producción. Esperar autorización expresa.
