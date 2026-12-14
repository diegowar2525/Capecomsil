-- Ejecutar en una transacción. La diferencia es neto facturado menos neto liquidado.
DO $$
DECLARE caso record; facturas integer[]; liquidaciones integer[]; total_facturado numeric; total_liquidado numeric;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    FOR caso IN SELECT * FROM (VALUES
        ('SILVAN-2026-01-149', ARRAY['149'], ARRAY[5,7], 5, DATE '2026-01-01', 10450.00, 10345.50,
            'BBHY-BABA corresponde a las dos estaciones Silvan. El neto facturado excede en $104,50 el neto liquidado.'),
        ('ROcio-2026-02-147-152', ARRAY['147','152'], ARRAY[24], 6, DATE '2026-02-01', 544.00, 544.00,
            'Conciliación conjunta confirmada: dos facturas sobre una sola liquidación de Rocío.'),
        ('RIO-VERDE-2026-03-159', ARRAY['159'], ARRAY[27], 4, DATE '2026-03-01', 3288.00, 3329.67,
            'La liquidación incluye un recargo de $41,67 frente al importe facturado.'),
        ('MAXFUEL-2026-03-166', ARRAY['166'], ARRAY[28,29,30,31], 7, DATE '2026-03-01', 8326.00, 8226.00,
            'La factura excede en $100,00 el conjunto de liquidaciones. Se conserva el importe emitido.')
    ) AS x(id, numeros, ids, empresa, mes, facturado, liquidado, nota)
    LOOP
        SELECT array_agg(f.id_factura), SUM(f.valor_neto) INTO facturas,total_facturado FROM factura f
        JOIN factura_periodo_fuente s USING(id_factura)
        WHERE f.numero_factura=ANY(caso.numeros) AND f.historico AND f.estado='REGISTRADA'
            AND f.id_empresa=caso.empresa AND s.mes_servicio=caso.mes;
        SELECT array_agg(l.id_liquidacion), SUM(l.total_liquidacion) INTO liquidaciones,total_liquidado
        FROM liquidacion l JOIN gasolinera g USING(id_gasolinera)
        WHERE l.id_liquidacion=ANY(caso.ids) AND l.estado='CONFIRMADA' AND g.id_empresa=caso.empresa
            AND l.periodo_inicio=caso.mes AND l.periodo_fin=(caso.mes+interval '1 month'-interval '1 day')::date;
        IF cardinality(facturas) IS DISTINCT FROM cardinality(caso.numeros)
           OR cardinality(liquidaciones) IS DISTINCT FROM cardinality(caso.ids)
           OR total_facturado IS DISTINCT FROM caso.facturado OR total_liquidado IS DISTINCT FROM caso.liquidado
           OR EXISTS (
              SELECT 1 FROM factura_liquidacion_consulta v
              WHERE (v.id_factura=ANY(facturas) OR v.id_liquidacion=ANY(liquidaciones))
                AND v.vigente AND v.id_grupo IS DISTINCT FROM caso.id
           ) THEN
            RAISE EXCEPTION 'Cambió el respaldo del grupo %',caso.id;
        END IF;

        INSERT INTO conciliacion_historica_grupo VALUES (caso.id,total_facturado-total_liquidado,caso.nota)
        ON CONFLICT (id_grupo) DO UPDATE SET respaldo=EXCLUDED.respaldo
        WHERE conciliacion_historica_grupo.diferencia_neta=EXCLUDED.diferencia_neta;
        IF NOT FOUND THEN RAISE EXCEPTION 'La diferencia del grupo % cambió',caso.id; END IF;
        INSERT INTO conciliacion_historica_grupo_factura SELECT unnest(facturas),caso.id ON CONFLICT DO NOTHING;
        INSERT INTO conciliacion_historica_grupo_liquidacion SELECT unnest(liquidaciones),caso.id ON CONFLICT DO NOTHING;
        IF (SELECT count(*) FROM conciliacion_historica_grupo_factura WHERE id_grupo=caso.id)<>cardinality(facturas)
           OR (SELECT count(*) FROM conciliacion_historica_grupo_liquidacion WHERE id_grupo=caso.id)<>cardinality(liquidaciones) THEN
            RAISE EXCEPTION 'Los miembros del grupo % no coinciden',caso.id;
        END IF;
    END LOOP;
END;
$$;
