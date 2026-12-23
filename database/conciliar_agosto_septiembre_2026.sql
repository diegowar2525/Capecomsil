-- Requiere migración 090, cierre histórico de viáticos y conciliación de julio.
BEGIN;
DO $$
DECLARE
    peaje integer;
    ortega integer;
    pago integer;
    ajuste integer;
BEGIN
    LOCK TABLE conciliacion_mechita_origen IN SHARE ROW EXCLUSIVE MODE;
    SELECT r.id_resolucion INTO STRICT peaje FROM costo_resolucion r
    JOIN viaje v USING(id_viaje) JOIN vehiculo e USING(id_vehiculo) JOIN chofer ch USING(id_chofer)
    WHERE v.id_viaje=2210 AND v.fecha_inicio='2026-08-23' AND e.placa='AAJ0810' AND ch.nombre='PEREZ'
      AND v.estado='REGISTRADO' AND r.estado='VIGENTE' AND r.historico AND r.estimado=18 FOR UPDATE OF r;
    IF NOT EXISTS(SELECT FROM costo_resolucion_legado WHERE origen='2026-08:GASTO MECHITA!65:PEAJE:2137') THEN
        IF EXISTS(SELECT FROM costo_resolucion_legado WHERE numero_comprobante='2137' AND estado='REGISTRADO')
            THEN RAISE EXCEPTION 'Revisar ticket 2137'; END IF;
        UPDATE costo_resolucion SET importe_real=6,motivo='Asignación aproximada del ticket 2137 al viaje extra Pascuales–Babahoyo de Pérez del 23/08'
        WHERE id_resolucion=peaje AND importe_real=0;
        IF NOT FOUND THEN RAISE EXCEPTION 'Revisar peaje de Pérez'; END IF;
        INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,descripcion,observacion,estado)
        SELECT peaje,'2026-08:GASTO MECHITA!65:PEAJE:2137','2026-09-23',6,id_vehiculo,'2137','PEAJE BBHY-TRONCAL',
            'Fecha original 23/09 en Excel de agosto. Se reconoce el 23/08 por secuencia de tickets y viaje 2136. Asignación estimada.','REGISTRADO'
        FROM viaje WHERE id_viaje=2210;
    END IF;

    SELECT r.id_resolucion INTO STRICT ortega FROM costo_resolucion r
    JOIN costo_resolucion_legado l USING(id_resolucion) JOIN viatico_chofer vc USING(id_viatico_chofer)
    JOIN chofer ch USING(id_chofer)
    WHERE l.origen='RECLASIFICACION:GASTO:164' AND l.numero_comprobante IS NULL AND l.monto=12
      AND ch.nombre='ORTEGA' AND vc.fecha='2026-08-25' AND r.estimado=12 AND r.historico AND r.estado='VIGENTE'
    FOR UPDATE OF r;
    UPDATE costo_resolucion_legado SET estado='ANULADO',fecha_anulacion=LOCALTIMESTAMP,
        motivo_anulacion='Estimación sin comprobante. Se conserva solo el viático estimado.'
    WHERE id_resolucion=ortega AND origen='RECLASIFICACION:GASTO:164' AND estado='REGISTRADO';
    IF FOUND THEN
        UPDATE costo_resolucion SET importe_real=0,motivo='Cierre histórico sin desembolso documentado. Estimación de Ortega conservada.'
        WHERE id_resolucion=ortega AND importe_real=12;
        IF NOT FOUND THEN RAISE EXCEPTION 'Revisar viático de Ortega'; END IF;
    END IF;

    INSERT INTO fecha_reconocimiento_costo_legado(origen,fecha)
    SELECT l.origen,l.fecha FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
    JOIN viatico_chofer vc USING(id_viatico_chofer)
    WHERE (l.numero_comprobante,l.fecha) IN (('2123',DATE '2026-08-16'),('2157',DATE '2026-08-31'))
      AND vc.fecha BETWEEN '2026-09-01' AND '2026-09-30' AND l.monto=15
      AND l.estado='REGISTRADO' AND r.estado='VIGENTE'
    ON CONFLICT (origen) DO NOTHING;
    IF (SELECT sum(l.monto) FROM costo_resolucion_legado l JOIN fecha_reconocimiento_costo_legado f USING(origen)
        WHERE l.numero_comprobante IN ('2123','2157') AND l.estado='REGISTRADO' AND f.fecha=l.fecha
        AND f.fecha BETWEEN '2026-08-01' AND '2026-08-31') IS DISTINCT FROM 90::numeric
    THEN RAISE EXCEPTION 'Revisar viáticos reconocidos en agosto'; END IF;

    IF NOT EXISTS (SELECT FROM conciliacion_mechita_origen WHERE referencia='2026-08:G112') THEN
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,fecha,monto,descripcion,observacion)
        SELECT c.id_categoria_gasto,p.id_proveedor,'2026-08-31',174.86,'diferencia de mechita con capecomsil',
            'Provisional. GASTO MECHITA G112 de agosto 7680,36 menos filas 4 a 98 por 7505,50.'
        FROM categoria_gasto c CROSS JOIN proveedor p WHERE c.nombre='Diferencias de conciliación' AND upper(trim(p.nombre))='MECHITA'
        RETURNING id_gasto INTO STRICT ajuste;
        INSERT INTO conciliacion_mechita_origen(referencia,id_gasto) VALUES('2026-08:G112',ajuste);
    END IF;

    SELECT p.id_pago_proveedor INTO STRICT pago FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor)
    WHERE f.numero_factura='HIST-FLETE-2163' AND f.estado='REGISTRADA' AND p.numero_comprobante='2163'
      AND p.fecha_pago='2026-09-01' AND p.monto=150 AND p.estado='REGISTRADO' AND p.numero_cheque IS NULL;
    INSERT INTO conciliacion_mechita_origen(referencia,id_pago_proveedor) VALUES('2026-09:2163',pago)
    ON CONFLICT (referencia) DO NOTHING;
    INSERT INTO ajuste_conciliacion_mechita(referencia,fecha,importe,motivo)
    VALUES ('2026-09:G162','2026-09-30',-2215.70,'Provisional autorizado. GASTO MECHITA septiembre G162 8342,58 menos detalle completo 10558,28. Plantilla con valores repetidos de agosto.')
    ON CONFLICT (referencia) DO NOTHING;
END $$;
COMMIT;
