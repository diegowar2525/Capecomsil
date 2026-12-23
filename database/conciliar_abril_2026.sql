-- Ejecutar después de importar abril y aplicar 088. No crear documentos si faltan las fuentes.
DO $$
DECLARE
    sri int; mechita int; cat int; doc int; gasto_nuevo int; placa_id int; origen record;
    motivo text := 'Reclasificado como gasto adicional financiado por Mechita. Abril 2026';
BEGIN
    LOCK TABLE gasto, factura_proveedor, pago_proveedor IN SHARE ROW EXCLUSIVE MODE;
    SELECT id_proveedor INTO STRICT mechita FROM proveedor WHERE upper(trim(nombre))='MECHITA';
    SELECT id_vehiculo INTO STRICT placa_id FROM vehiculo WHERE placa='RAB3947';
    IF EXISTS (SELECT FROM factura_proveedor WHERE numero_factura='REF-CH-885-202604') THEN
        RAISE NOTICE 'Conciliación ya aplicada';
        RETURN;
    END IF;
    IF EXISTS (SELECT FROM pago_proveedor WHERE numero_cheque='885' AND estado='REGISTRADO') THEN
        RAISE EXCEPTION 'Cheque 885 ya registrado';
    END IF;
    SELECT id_proveedor INTO sri FROM proveedor WHERE upper(trim(nombre))='SRI - ANT';
    IF sri IS NULL THEN INSERT INTO proveedor(nombre) VALUES('SRI - ANT') RETURNING id_proveedor INTO sri; END IF;
    SELECT id_categoria_compra INTO cat FROM categoria_compra WHERE lower(nombre)='matrículas';
    IF cat IS NULL THEN INSERT INTO categoria_compra(nombre) VALUES('Matrículas') RETURNING id_categoria_compra INTO cat; END IF;
    INSERT INTO factura_proveedor(id_proveedor,numero_factura,fecha_emision,fecha_vencimiento,total,historico,descuento_total,impuestos,
        fecha_corte,archivo_origen,hoja_origen,fila_origen,huella_origen,id_categoria_compra,descripcion_compra)
    VALUES(sri,'REF-CH-885-202604','2026-04-23','2026-04-23',645.34,true,NULL,NULL,'2026-04-01',
        'ENERO -2026-new.xlsm','CHEQUES',71,'9a9169396cd4f390a69cc5b7e69113cd03235cdfec65020e224d4735ed8bab3f',
        cat,'Sin factura fiscal. PAGO MATRICULA ANUAL GNE$160,5- AAJ$212,81- JAA$272,03')
    RETURNING id_factura_proveedor INTO doc;
    INSERT INTO pago_proveedor(id_factura_proveedor,fecha_pago,monto,forma_pago,numero_cheque)
    VALUES(doc,'2026-04-23',645.34,'CHEQUE','885');
    INSERT INTO gasto_documento_origen
    SELECT g.id_gasto,doc,true FROM gasto g JOIN vehiculo v USING(id_vehiculo)
    WHERE g.fecha='2026-04-23' AND g.estado='REGISTRADO' AND g.numero_comprobante='885'
        AND (v.placa,g.monto) IN (('GNE0711',160.50),('AAJ0810',212.81),('JAA2001',272.03));
    IF (SELECT count(DISTINCT id_vehiculo)<>3 OR sum(monto)<>645.34 FROM gasto JOIN gasto_documento_origen USING(id_gasto)
        WHERE id_factura_proveedor=doc) THEN RAISE EXCEPTION 'Revisar desglose del cheque 885'; END IF;

    SELECT id_categoria_gasto INTO cat FROM categoria_gasto WHERE upper(nombre)='IESS';
    IF cat IS NULL THEN INSERT INTO categoria_gasto(nombre) VALUES('IESS') RETURNING id_categoria_gasto INTO cat; END IF;
    FOR origen IN SELECT * FROM (VALUES
        ('HIST-IESS-1856',41,DATE '2026-04-13',27.08,NULL::int,'1856','Primera cuota de préstamo quirografario IESS - Luis Pérez'),
        ('HIST-IESS-AREVALO-2026-04',112,DATE '2026-04-30',274.50,placa_id,NULL,'IESS Arévalo - Abril 2026')
    ) AS x(numero,fila,dia,valor,vehiculo,ticket,detalle) LOOP
        SELECT f.id_factura_proveedor INTO STRICT doc FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
        WHERE f.historico AND f.estado='REGISTRADA' AND f.numero_factura=origen.numero AND f.total=origen.valor
            AND f.fecha_emision=origen.dia AND f.archivo_origen='ABRIL-2026.xlsm' AND f.hoja_origen='GASTO MECHITA'
            AND f.fila_origen=origen.fila AND upper(pr.nombre)='IESS';
        UPDATE pago_proveedor SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion=motivo
        WHERE id_factura_proveedor=doc AND estado='REGISTRADO' AND monto=origen.valor AND numero_cheque IS NULL;
        IF NOT FOUND THEN RAISE EXCEPTION 'Pago IESS inesperado %',origen.numero; END IF;
        UPDATE factura_proveedor SET estado='ANULADA',fecha_anulacion=now(),motivo_anulacion=motivo WHERE id_factura_proveedor=doc;
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,id_vehiculo,fecha,monto,descripcion,numero_comprobante,observacion)
        VALUES(cat,mechita,origen.vehiculo,origen.dia,origen.valor,origen.detalle,origen.ticket,
            'GASTO MECHITA abril, fila '||origen.fila||'. Referencia interna '||origen.numero) RETURNING id_gasto INTO gasto_nuevo;
        INSERT INTO gasto_documento_origen VALUES(gasto_nuevo,doc,false);
    END LOOP;
END $$;
