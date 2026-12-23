-- Después de la conciliación de junio y de la carga de agosto.
BEGIN;
DO $$
DECLARE
    pago integer;
    ajuste integer;
    mechita integer;
    categoria integer;
    origen_viatico text;
BEGIN
    LOCK TABLE conciliacion_mechita_origen IN SHARE ROW EXCLUSIVE MODE;
    SELECT p.id_pago_proveedor INTO STRICT pago
    FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor)
    WHERE f.numero_factura='HIST-FLETE-2047' AND f.estado='REGISTRADA'
      AND p.numero_comprobante='2047' AND p.fecha_pago='2026-07-01' AND p.monto=130
      AND p.estado='REGISTRADO' AND p.numero_cheque IS NULL;
    INSERT INTO conciliacion_mechita_origen(referencia,id_pago_proveedor)
    VALUES ('2026-07:2047',pago) ON CONFLICT (referencia) DO NOTHING;

    SELECT l.origen INTO STRICT origen_viatico
    FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
    JOIN viatico_chofer vc USING(id_viatico_chofer)
    WHERE l.origen='2026-08:ajuste-2089:9:VIATICO' AND l.numero_comprobante='2089'
      AND l.fecha='2026-07-27' AND l.monto=15 AND l.estado='REGISTRADO'
      AND r.estado='VIGENTE' AND vc.fecha='2026-08-01';
    INSERT INTO fecha_reconocimiento_costo_legado(origen,fecha)
    VALUES(origen_viatico,'2026-07-27') ON CONFLICT (origen) DO NOTHING;

    SELECT id_proveedor INTO STRICT mechita FROM proveedor WHERE upper(trim(nombre))='MECHITA';
    SELECT id_categoria_gasto INTO STRICT categoria FROM categoria_gasto WHERE nombre='Diferencias de conciliación';
    IF NOT EXISTS (SELECT FROM gasto WHERE numero_comprobante='2045' AND estado='REGISTRADO'
            AND fecha='2026-06-30' AND monto=53.72)
        OR EXISTS (SELECT FROM gasto WHERE numero_comprobante='2045' AND estado='REGISTRADO'
            AND fecha BETWEEN '2026-07-01' AND '2026-07-31') THEN
        RAISE EXCEPTION 'Revisar IESS 2045 antes de conciliar julio';
    END IF;
    IF NOT EXISTS (SELECT FROM conciliacion_mechita_origen WHERE referencia='2026-07:G93') THEN
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,fecha,monto,descripcion,observacion)
        VALUES(categoria,mechita,'2026-07-31',601.68,'diferencia de mechita con capecomsil',
            'Provisional. GASTO MECHITA julio G93 menos G80. Diferencia de 547,96 más 53,72 de Oficina sin justificar. El IESS 2045 se conserva en junio.')
        RETURNING id_gasto INTO ajuste;
        INSERT INTO conciliacion_mechita_origen(referencia,id_gasto) VALUES('2026-07:G93',ajuste);
    END IF;
    IF NOT EXISTS (SELECT FROM conciliacion_mechita_origen WHERE referencia='2026-07:2047' AND id_pago_proveedor=pago)
       OR NOT EXISTS (SELECT FROM fecha_reconocimiento_costo_legado WHERE origen=origen_viatico AND fecha='2026-07-27')
       OR NOT EXISTS (SELECT FROM conciliacion_mechita_origen JOIN gasto USING(id_gasto)
            WHERE referencia='2026-07:G93' AND fecha='2026-07-31' AND estado='REGISTRADO' AND monto=601.68 AND id_proveedor=mechita)
    THEN RAISE EXCEPTION 'Revisar vínculos de julio'; END IF;
END $$;
COMMIT;
