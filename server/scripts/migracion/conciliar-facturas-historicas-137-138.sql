-- Ejecutar en una transacción, en orden de fecha de emisión y número de factura.
DO $$
DECLARE conciliadas integer;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    WITH respaldo(numero, estacion, total, cliente_documento, ubicacion) AS (
        VALUES ('137', 'RIO VERDE', 3096.00, NULL::text, 'NOVIEMBRE-2026.xlsm · FACTURACION!30 · Río Verde, enero 2026.'),
               ('138', 'SAN JACINTO', 96.00, 'FASTGAS S.A.S', 'NOVIEMBRE-2026.xlsm · FACTURACION!31 · San Jacinto, enero 2026.')
    )
    INSERT INTO factura_liquidacion_historica(id_factura,id_liquidacion,cliente_documento,respaldo)
    SELECT f.id_factura,l.id_liquidacion,r.cliente_documento,r.ubicacion
    FROM respaldo r JOIN factura f ON f.numero_factura=r.numero AND f.historico AND f.valor_neto=r.total
    JOIN gasolinera g ON g.id_empresa=f.id_empresa AND g.nombre=r.estacion
    JOIN liquidacion l ON l.id_gasolinera=g.id_gasolinera AND l.total_liquidacion=r.total
    WHERE f.fecha_emision=DATE '2026-02-04' AND f.estado='REGISTRADA' AND l.estado='CONFIRMADA'
      AND l.periodo_inicio=DATE '2026-01-01' AND l.periodo_fin=DATE '2026-01-31'
    ORDER BY f.fecha_emision,f.numero_factura
    ON CONFLICT (id_factura,id_liquidacion) DO UPDATE SET respaldo=EXCLUDED.respaldo
    WHERE factura_liquidacion_historica.cliente_documento IS NOT DISTINCT FROM EXCLUDED.cliente_documento;
    GET DIAGNOSTICS conciliadas = ROW_COUNT;
    IF conciliadas <> 2 THEN
        RAISE EXCEPTION 'Se esperaban 2 vínculos respaldados; coincidieron %', conciliadas;
    END IF;
END;
$$;
