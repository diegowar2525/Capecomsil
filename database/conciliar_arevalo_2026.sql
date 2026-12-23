-- Ejecutar tras corregir_retornos_periodos_2026.sql en la carga histórica de 2026.
BEGIN;
DO $$
DECLARE
    julio costo_resolucion_legado%ROWTYPE;
    noviembre movimiento_financiero_historico%ROWTYPE;
    trabajo integer;
    resol integer;
BEGIN
    SELECT * INTO STRICT julio FROM costo_resolucion_legado
    WHERE numero_comprobante='2091' AND fecha='2026-07-28' AND estado='REGISTRADO'
      AND origen LIKE '2026-07:GASTO MECHITA!72:VIAT:%' FOR UPDATE;
    SELECT * INTO STRICT noviembre FROM movimiento_financiero_historico
    WHERE numero_comprobante='2453' AND fecha='2026-11-29' AND beneficiario='AREVALO'
      AND concepto='DESEMBOLSO_PENDIENTE' FOR UPDATE;

    IF julio.monto=29 AND noviembre.monto=114 THEN
        UPDATE costo_resolucion SET importe_real=12, motivo='Ticket 2091 de $29 repartido en viático $12, peaje $12 y stop $5'
        WHERE id_resolucion=julio.id_resolucion AND estado='VIGENTE' AND historico AND importe_real=29
          AND id_viatico_chofer IN (SELECT id_viatico_chofer FROM viatico_chofer WHERE fecha=julio.fecha AND id_chofer=1);
        IF NOT FOUND THEN RAISE EXCEPTION 'Revisar resolución del 2091'; END IF;
        UPDATE costo_resolucion_legado SET monto=12 WHERE id_legado=julio.id_legado;

        INSERT INTO costo_resolucion(id_viaje,estimado,importe_real,motivo,historico)
        SELECT v.id_viaje,c.valor,12,'Peaje de Babahoyo, reparto histórico del ticket 2091',true
        FROM viaje v JOIN costo_viaje c USING(id_viaje)
        WHERE v.id_viaje=3176 AND v.id_chofer=1 AND v.id_vehiculo=7 AND v.fecha_inicio=julio.fecha
          AND v.estado='REGISTRADO' AND c.tipo_costo='PEAJE' AND c.valor=12 RETURNING id_resolucion INTO STRICT resol;
        INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,descripcion,estado)
        VALUES(resol,'2026-07:GASTO MECHITA!72:PEAJE:3176',julio.fecha,12,7,'2091',julio.descripcion,'REGISTRADO');

        INSERT INTO mantenimiento(id_vehiculo,fecha_inicio,tipo,clase,monto,descripcion,observacion,id_tipo_trabajo_mantenimiento)
        SELECT 7,julio.fecha,nombre,'CORRECTIVO',5,'ARREGLO DEL STOP','Mechita, ticket 2091. Reparto histórico aprobado.',id_tipo_trabajo_mantenimiento
        FROM tipo_trabajo_mantenimiento WHERE estado AND nombre='Reparación eléctrica' RETURNING id_mantenimiento INTO STRICT trabajo;
        INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto,numero_comprobante,descripcion)
        VALUES(trabajo,julio.fecha,5,'2091',julio.descripcion);

        INSERT INTO costo_resolucion(id_viatico_chofer,estimado,importe_real,motivo,historico)
        SELECT id_viatico_chofer,total,15,'Reparto estimado del ticket semanal 2453 aprobado para el 30/11',true
        FROM viatico_chofer WHERE fecha='2026-11-30' AND id_chofer=1 AND total=12
        RETURNING id_resolucion INTO STRICT resol;
        INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,descripcion,estado)
        VALUES(resol,'2026-11:GASTO MECHITA!114:VIAT:2026-11-30',noviembre.fecha,15,7,'2453',noviembre.observacion,'REGISTRADO');
        UPDATE movimiento_financiero_historico SET monto=99,
            observacion=observacion||' | Original $114. Viático 30/11 $15. Reservar $99 para conciliar del 01 al 05/12/2026.'
        WHERE id_movimiento_financiero_historico=noviembre.id_movimiento_financiero_historico;
    ELSIF julio.monto<>12 OR noviembre.monto<>99 THEN
        RAISE EXCEPTION 'Importes inesperados en los comprobantes 2091 o 2453';
    END IF;

    IF (SELECT array_agg(l.monto ORDER BY l.monto) FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
        WHERE l.numero_comprobante='2091' AND l.fecha=julio.fecha AND l.estado='REGISTRADO' AND r.estado='VIGENTE') IS DISTINCT FROM ARRAY[12,12]::numeric[]
       OR (SELECT sum(monto) FROM mantenimiento_pago WHERE numero_comprobante='2091' AND fecha=julio.fecha AND estado='REGISTRADO') IS DISTINCT FROM 5
       OR (SELECT sum(monto) FROM costo_resolucion_legado WHERE numero_comprobante='2453' AND fecha=noviembre.fecha AND estado='REGISTRADO') IS DISTINCT FROM 15
       OR (SELECT monto FROM movimiento_financiero_historico WHERE id_movimiento_financiero_historico=noviembre.id_movimiento_financiero_historico) IS DISTINCT FROM 99
    THEN RAISE EXCEPTION 'Reparto inconsistente'; END IF;
END $$;
COMMIT;
