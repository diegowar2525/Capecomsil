-- Ejecutar tras cargar junio, el ajuste 2038 de julio y la conciliación del IESS.
DO $$
DECLARE
    pago int; credito int; ajuste int; categoria int; mechita int;
BEGIN
    LOCK TABLE conciliacion_mechita_origen IN SHARE ROW EXCLUSIVE MODE;
    SELECT p.id_pago_proveedor INTO STRICT pago FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor)
    WHERE f.numero_factura='10318' AND f.hoja_origen='GASTO MECHITA' AND f.fila_origen=13
        AND p.numero_comprobante='1982' AND p.fecha_pago='2026-06-02' AND p.monto=120
        AND p.estado='REGISTRADO' AND f.estado='REGISTRADA' AND p.numero_cheque IS NULL;
    SELECT p.id_prestamo INTO STRICT credito FROM prestamo p JOIN movimiento_financiero_historico h
        ON h.id_movimiento_financiero_historico=p.origen
    WHERE h.numero_comprobante='2040' AND p.fecha='2026-06-29' AND p.tipo='OTORGADO'
        AND p.monto=200 AND p.fecha_anulacion IS NULL AND p.numero_cheque IS NULL;
    INSERT INTO conciliacion_mechita_origen(referencia,id_pago_proveedor) VALUES('2026-06:1982',pago)
        ON CONFLICT (referencia) DO NOTHING;
    INSERT INTO conciliacion_mechita_origen(referencia,id_prestamo) VALUES('2026-06:2040',credito)
        ON CONFLICT (referencia) DO NOTHING;

    INSERT INTO fecha_reconocimiento_costo_legado(origen,fecha)
    SELECT origen,fecha FROM costo_resolucion_legado WHERE origen LIKE '2026-07:ajuste-2038:%'
        AND numero_comprobante='2038' AND fecha='2026-06-29' AND estado='REGISTRADO'
    ON CONFLICT (origen) DO NOTHING;
    IF (SELECT sum(l.monto) FROM costo_resolucion_legado l JOIN fecha_reconocimiento_costo_legado f USING(origen)
        WHERE l.origen LIKE '2026-07:ajuste-2038:%' AND l.estado='REGISTRADO' AND f.fecha='2026-06-29')
        IS DISTINCT FROM 114::numeric THEN RAISE EXCEPTION 'Revisar ticket 2038'; END IF;

    IF NOT EXISTS (SELECT FROM conciliacion_mechita_origen WHERE referencia='2026-06:G126') THEN
        SELECT id_proveedor INTO STRICT mechita FROM proveedor WHERE upper(trim(nombre))='MECHITA';
        SELECT id_categoria_gasto INTO categoria FROM categoria_gasto WHERE nombre='Diferencias de conciliación';
        IF categoria IS NULL THEN
            INSERT INTO categoria_gasto(nombre) VALUES('Diferencias de conciliación') RETURNING id_categoria_gasto INTO categoria;
        END IF;
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,fecha,monto,descripcion,observacion)
        VALUES(categoria,mechita,'2026-06-30',172.06,'diferencia de mechita con capecomsil',
            'Provisional. GASTO MECHITA G126 de junio de 2026. Declarado 9107,37 menos documentado 8935,31.')
        RETURNING id_gasto INTO ajuste;
        INSERT INTO conciliacion_mechita_origen(referencia,id_gasto) VALUES('2026-06:G126',ajuste);
    END IF;
END $$;
