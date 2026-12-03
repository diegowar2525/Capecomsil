# 057 — Costos incurridos de viajes anulados

Requiere 056. El estado operativo ya no determina por sí solo la existencia de costos. `conservar_costos` es verdadero por defecto; `kilometraje_efectivo` es opcional, decimal no negativo. Desconocido se conserva como NULL y no se interpreta como cero ni como recorrido completo.

## Instalación

Para una base existente, ejecutar manualmente desde `server/`:

```powershell
node scripts/aplicar-viajes-anulados-costos.js
```

El script usa la base configurada en `.env`, transacción y bloqueo compartido; comprueba la migración previa y evita reaplicar 057. No fue ejecutado sobre la base principal durante esta implementación. Una base nueva carga `schema.sql`, que ya incorpora 057.

## Históricos existentes

Los anulados con filas de costos o resoluciones vigentes conservan costos; los que no tienen evidencia quedan sin costos. No se regeneran retroactivamente los importes diarios que versiones anteriores retiraron. Se guarda el estado y todas las filas originales de costos en `migracion_057_viaje`. El combustible de anulados existentes pasa a pendiente, con su estimación anterior conservada en esa evidencia; no se afirma que el recorrido previsto fue efectivamente realizado. Al registrar kilómetros posteriormente, se reutilizan los parámetros históricos de la evidencia.

La migración no anula resoluciones, facturas ni pagos. Se protege la eliminación de un peaje resuelto y la declaración sin costos cuando contradice resoluciones vigentes. Las asignaciones diarias se distribuyen entre registrados y anulados que conservan costos; no representan pagos adicionales.

## Operación

`POST /api/viajes/:id/anular` admite `motivo`, `conservar_costos` (predeterminado true), `kilometraje_efectivo` opcional y `version`. La interfaz envía la versión. Conserva el bloqueo global y la transacción; una liquidación vigente sigue impidiendo anular hasta corregirla por su flujo.

`PUT /api/viajes/:id/costos-anulacion`, permiso `viajes.editar`, permite corregir la decisión o completar kilómetros con motivo e historial; no reabre el viaje. El formulario muestra esa acción en anulados. Una resolución vigente requiere su mecanismo de corrección antes de declarar sin costos.

El consumo se recalcula con kilómetros efectivos y parámetros históricos. Sin kilómetros conocidos se presenta `PENDIENTE_ESTIMACION`, sin costo ni consumo cero inventados. Los totales estimados son parciales y se identifican así. Producción, ingresos y liquidaciones continúan excluyendo todos los anulados. El criterio de combustible adquirido del resumen mensual no se sustituye por consumo calculado.

## Enero

Fuente: paquete regenerado `.local-migracion/enero-2026-anulados-costos/importacion.json`. Santa Martha permanece ANULADO en sus nueve filas, con `conservar_costos=true` y kilometraje NULL. La última instrucción del usuario revoca expresamente el uso de 62 km efectivos. Las asociaciones de PCO0466 y exclusiones 1626/1630/FLETE permanecen.

Nuevo ensayo: `capecomsil_ensayo_enero_20261202_anulados_costos`. No promover el ensayo anterior. El promotor exige la marca 057, los 318 registrados/9 anulados y los nueve combustibles pendientes. Cero incidencias de desembolsos no significa combustible completamente estimado.

## Validación ejecutada el 2 de diciembre de 2026

- Backend completo en PostgreSQL temporal: 150/150 aprobadas, sin omitidas. Incluye la migración desde 056, anulación con y sin costos, resolución anterior/posterior, documentos/pagos intactos, distribución diaria compartida, kilometraje efectivo, historial, versión obsoleta y exclusión de liquidaciones/ingresos.
- Frontend: 83/83 aprobadas; compilación correcta. Lint sin errores, con tres advertencias previas en AppLayout/useResumen.
- Paquete histórico: simulación y nuevo ensayo persistente; segunda carga sin inserciones. 318 registrados, 9 anulados, 12 liquidaciones de viajes realizados, $7.085,71 conciliados y nueve combustibles pendientes de estimación.
- Informe: `.local-migracion/enero-2026-anulados-costos/RESULTADO_IMPORTACION.json`. Logs de suites en `.local-migracion/tests-anulados-backend-final.log` y `.local-migracion/tests-anulados-client.log`.
- No se aplicó la migración a la base principal ni se ejecutó promoción. No se hizo inspección visual manual de la nueva interfaz.
