-- Tras la carga histórica y la conciliación de abril (088).
DO $$
DECLARE
    mechita int; categoria int; rab int; aaj int; doc int; nuevo int; fila record;
    motivo text := 'Reclasificado como gasto adicional financiado por Mechita. Junio 2026';
    fuente text := 'MAYO-2026.xlsm, GASTO MECHITA H122 e I125. IESS Arévalo, fecha de cierre.';
BEGIN
    LOCK TABLE gasto, factura_proveedor, pago_proveedor IN SHARE ROW EXCLUSIVE MODE;
    SELECT id_proveedor INTO STRICT mechita FROM proveedor WHERE upper(trim(nombre))='MECHITA';
    SELECT id_categoria_gasto INTO STRICT categoria FROM categoria_gasto WHERE upper(nombre)='IESS';
    SELECT id_vehiculo INTO STRICT rab FROM vehiculo WHERE placa='RAB3947';
    SELECT id_vehiculo INTO STRICT aaj FROM vehiculo WHERE placa='AAJ0810';
    IF NOT EXISTS (SELECT FROM gasto WHERE observacion=fuente) THEN
        IF EXISTS (SELECT FROM gasto WHERE fecha BETWEEN '2026-05-01' AND '2026-05-31'
            AND estado='REGISTRADO' AND id_vehiculo=rab AND (monto=274.50 OR id_categoria_gasto=categoria)) THEN
            RAISE EXCEPTION 'Revisar posible duplicado de mayo';
        END IF;
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,id_vehiculo,fecha,monto,descripcion,observacion)
        VALUES(categoria,mechita,rab,'2026-05-31',274.50,'IESS Arévalo - Mayo 2026',fuente);
    END IF;
    FOR fila IN SELECT * FROM (VALUES
        ('2006',45,DATE '2026-06-09',53.60,aaj,'Préstamo quirografario IESS de Luis Pérez, abril y mayo'),
        ('2045',101,DATE '2026-06-30',53.72,aaj,'Pago crédito IESS de Luis Pérez'),
        ('78010',104,DATE '2026-06-30',274.50,rab,'Pago planilla y préstamo IESS Arévalo')
    ) AS x(ticket,origen,dia,valor,vehiculo,detalle) LOOP
        SELECT f.id_factura_proveedor INTO STRICT doc FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
        WHERE f.historico AND f.numero_factura='HIST-IESS-JUN-'||fila.ticket AND f.total=fila.valor
            AND f.fecha_emision=fila.dia AND f.archivo_origen='JUNIO--2026.xlsm' AND f.hoja_origen='GASTO MECHITA'
            AND f.fila_origen=fila.origen AND upper(pr.nombre)='IESS';
        IF EXISTS(SELECT FROM gasto_documento_origen WHERE id_factura_proveedor=doc AND NOT pago_directo) THEN CONTINUE; END IF;
        IF EXISTS(SELECT FROM gasto WHERE trim(numero_comprobante)=fila.ticket AND estado='REGISTRADO'
            AND fecha BETWEEN '2026-06-01' AND '2026-07-31') THEN RAISE EXCEPTION 'Ticket duplicado %',fila.ticket; END IF;
        UPDATE pago_proveedor SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion=motivo
        WHERE id_factura_proveedor=doc AND estado='REGISTRADO' AND monto=fila.valor AND fecha_pago=fila.dia
            AND numero_cheque IS NULL AND forma_pago='NO_DOCUMENTADA' AND numero_comprobante=fila.ticket;
        IF NOT FOUND THEN RAISE EXCEPTION 'Pago inesperado %',fila.ticket; END IF;
        UPDATE factura_proveedor SET estado='ANULADA',fecha_anulacion=now(),motivo_anulacion=motivo
        WHERE id_factura_proveedor=doc AND estado='REGISTRADA';
        IF NOT FOUND THEN RAISE EXCEPTION 'Documento inesperado %',fila.ticket; END IF;
        INSERT INTO gasto(id_categoria_gasto,id_proveedor,id_vehiculo,fecha,monto,descripcion,numero_comprobante,observacion)
        VALUES(categoria,mechita,fila.vehiculo,fila.dia,fila.valor,fila.detalle,fila.ticket,
            'GASTO MECHITA junio, fila '||fila.origen||'. HIST-IESS-JUN-'||fila.ticket) RETURNING id_gasto INTO nuevo;
        INSERT INTO gasto_documento_origen VALUES(nuevo,doc,false);
    END LOOP;
END $$;
