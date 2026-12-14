-- Ejecutar en una transacción. Fuente: ENERO -2026-new.xlsm, REGISTRO CHEQUES y CHEQUES.
-- Solo se clasifica una cuenta si tiene exactamente el cheque y el importe confirmados.
DO $$
DECLARE
    coincidencias integer;
BEGIN
    WITH evidencia(referencia, cheque, fecha, monto, total_factura, mes, respaldo) AS (
        VALUES
            ('181057', '827', DATE '2026-01-30', 2500.00, 2500.00, DATE '2026-01-01', 'REGISTRO CHEQUES!23: primera quincena de enero de 2026 a conductores.'),
            ('181827', '835', DATE '2026-02-12', 3000.00, 3000.00, DATE '2026-01-01', 'REGISTRO CHEQUES!31: segunda quincena de enero de 2026 a conductores.'),
            ('187864', '881', DATE '2026-04-20', 2401.06, 2401.06, DATE '2026-03-01', 'CHEQUES!66: segunda quincena de marzo de 2026. Destino sueldos confirmado por el usuario.'),
            ('18843', '893', DATE '2026-05-08', 2457.14, 2457.14, DATE '2026-04-01', 'CHEQUES!78: primera quincena de abril de 2026. Destino sueldos confirmado por el usuario.'),
            ('189537', '984', DATE '2026-05-20', 1950.00, 1950.08, DATE '2026-04-01', 'CHEQUES!80: segunda quincena de abril de 2026. Destino sueldos confirmado por el usuario.'),
            ('192176', '921', DATE '2026-07-03', 2051.04, 2051.04, DATE '2026-06-01', 'CHEQUES!102: primera quincena de junio de 2026. Destino sueldos confirmado por el usuario.'),
            ('19879', '927', DATE '2026-07-17', 2051.04, 2051.04, DATE '2026-06-01', 'CHEQUES!109: segunda quincena de junio de 2026. Destino sueldos confirmado por el usuario.')
    ), vinculadas AS (
        SELECT f.id_factura_proveedor, e.mes, e.respaldo
        FROM evidencia e
        JOIN factura_proveedor f ON f.numero_factura=e.referencia AND f.total=e.total_factura
        JOIN proveedor pr ON pr.id_proveedor=f.id_proveedor AND upper(btrim(pr.nombre))='MECHITA'
        JOIN pago_proveedor p ON p.id_factura_proveedor=f.id_factura_proveedor AND p.numero_cheque=e.cheque
            AND p.fecha_pago=e.fecha AND p.monto=e.monto AND p.estado='REGISTRADO'
        LEFT JOIN prestamo_mechita m ON m.id_factura_proveedor=f.id_factura_proveedor
        WHERE f.estado='REGISTRADA' AND f.importe_pagado_previo=0
            AND (m.id_factura_proveedor IS NULL OR (m.tipo_prestamo_mechita='SUELDOS' AND m.mes_sueldos=e.mes))
            AND NOT EXISTS (
                SELECT 1 FROM pago_proveedor otro
                WHERE otro.id_factura_proveedor=f.id_factura_proveedor AND otro.estado='REGISTRADO'
                    AND otro.id_pago_proveedor<>p.id_pago_proveedor
            )
        FOR UPDATE OF f, p
    )
    INSERT INTO prestamo_mechita (id_factura_proveedor,tipo_prestamo_mechita,mes_sueldos,respaldo_prestamo)
    SELECT id_factura_proveedor,'SUELDOS',mes,respaldo FROM vinculadas
    ON CONFLICT (id_factura_proveedor) DO UPDATE SET respaldo_prestamo=EXCLUDED.respaldo_prestamo
    WHERE prestamo_mechita.tipo_prestamo_mechita=EXCLUDED.tipo_prestamo_mechita
        AND prestamo_mechita.mes_sueldos=EXCLUDED.mes_sueldos;
    GET DIAGNOSTICS coincidencias = ROW_COUNT;
    IF coincidencias <> 7 THEN
        RAISE EXCEPTION 'Se esperaban 7 cheques confirmados; coincidieron %', coincidencias;
    END IF;
END $$;
