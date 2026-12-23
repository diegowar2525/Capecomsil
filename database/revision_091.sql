-- Ejecutar antes y después del despliegue en la misma base.
BEGIN READ ONLY;
SELECT current_database(), current_setting('server_version'), to_regclass('recibo_mechita') recibos,
       to_regclass('alta_historica_trayecto') altas;
SELECT (SELECT count(*) FROM viaje) viajes, (SELECT count(*) FROM factura_proveedor) facturas,
       (SELECT count(*) FROM pago_proveedor) pagos, (SELECT sum(monto) FROM costo_real_operativo) costos;

-- Revisar individualmente. No convertir documentos pagados, mixtos o anulados de forma automática.
SELECT f.id_factura_proveedor, f.numero_factura, f.fecha_emision, f.estado, f.total,
       f.importe_pagado_previo, f.importe_ajuste_cierre,
       (SELECT count(*) FROM pago_proveedor p WHERE p.id_factura_proveedor=f.id_factura_proveedor AND p.estado='REGISTRADO') pagos,
       a.id_abastecimiento_combustible,
       (SELECT count(*) FROM costo_resolucion r WHERE r.id_factura_proveedor=f.id_factura_proveedor) resoluciones
FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
LEFT JOIN abastecimiento_factura a USING(id_factura_proveedor)
WHERE upper(btrim(pr.nombre))='MECHITA'
AND (a.id_abastecimiento_combustible IS NOT NULL OR EXISTS (
    SELECT FROM costo_resolucion r WHERE r.id_factura_proveedor=f.id_factura_proveedor))
ORDER BY f.fecha_emision,f.id_factura_proveedor;

SELECT t.id_trayecto,t.estado,t.kilometros,p.importe,p.vigente_desde,p.vigente_hasta
FROM trayecto t JOIN terminal a ON a.id_terminal=t.id_terminal_origen
JOIN terminal b ON b.id_terminal=t.id_terminal_destino
LEFT JOIN configuracion_peaje_trayecto p ON p.id_trayecto=t.id_trayecto
WHERE upper(btrim(a.nombre))='PASCUALES' AND upper(btrim(b.nombre))='LA TRONCAL'
ORDER BY p.vigente_desde;
COMMIT;
