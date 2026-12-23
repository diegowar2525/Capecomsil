const pool = require('../config/database');

const chequeRegistrado = `
    p.estado = 'REGISTRADO'
    AND NULLIF(btrim(p.numero_cheque), '') IS NOT NULL
    AND (p.forma_pago = 'CHEQUE' OR p.forma_pago IS NULL)
`;

async function listarMeses(client = pool) {
    const { rows } = await client.query(`
        SELECT DISTINCT to_char(p.fecha_pago, 'YYYY-MM') mes
        FROM pago_proveedor p JOIN factura_proveedor f USING (id_factura_proveedor)
        WHERE ${chequeRegistrado} AND f.estado = 'REGISTRADA'
          AND p.fecha_pago >= DATE '2025-01-01'
        UNION SELECT to_char(fecha,'YYYY-MM') FROM flujo_prestamo
        WHERE numero_cheque IS NOT NULL AND NOT entrada AND fecha>=DATE '2025-01-01'
        ORDER BY mes
    `);
    return rows.map(({ mes }) => mes);
}

async function listar({ fecha_desde, fecha_hasta }, client = pool) {
    const { rows } = await client.query(`
        WITH abonos AS (
            SELECT btrim(p.numero_cheque) numero_cheque, p.fecha_pago, p.id_factura_proveedor,
                   SUM(p.monto) importe
            FROM pago_proveedor p
            WHERE p.fecha_pago BETWEEN $1 AND $2
              AND ${chequeRegistrado}
            GROUP BY 1, 2, 3
        ), facturas_mes AS (
            SELECT DISTINCT id_factura_proveedor FROM abonos
        ), conceptos AS (
            SELECT d.id_factura_proveedor,
                   json_agg(json_build_object('descripcion', d.descripcion, 'total', d.total_linea::text)
                       ORDER BY d.id_detalle_factura_proveedor) conceptos
            FROM detalle_factura_proveedor d JOIN facturas_mes USING (id_factura_proveedor)
            GROUP BY d.id_factura_proveedor
        ), pagos_acumulados AS (
            SELECT p.id_factura_proveedor, SUM(p.monto) importe,
                   json_agg(json_build_object('id_pago', p.id_pago_proveedor, 'fecha', p.fecha_pago, 'importe', p.monto::text,
                       'forma_pago', p.forma_pago, 'cheque', btrim(p.numero_cheque),
                       'comprobante', p.numero_comprobante, 'observacion', p.observacion)
                       ORDER BY p.fecha_pago, p.id_pago_proveedor) historial
            FROM pago_proveedor p JOIN facturas_mes USING (id_factura_proveedor)
            WHERE p.estado = 'REGISTRADO'
            GROUP BY p.id_factura_proveedor
        ), detalle AS (
            SELECT a.numero_cheque, a.fecha_pago, f.id_proveedor, pr.nombre proveedor,
                   f.id_factura_proveedor, f.numero_factura,
                   to_char(COALESCE(cm.periodo, m.mes_sueldos, f.periodo_sueldos, f.fecha_emision), 'YYYY-MM') mes_origen,
                   f.fecha_emision, f.total, a.importe, f.importe_pagado_previo, p.historial, COALESCE(c.conceptos,
                       CASE WHEN COALESCE(h.texto,f.descripcion_compra) IS NOT NULL THEN json_build_array(json_build_object('descripcion',COALESCE(h.texto,f.descripcion_compra),'total',f.total::text)) END) conceptos,
                   GREATEST(f.total - f.importe_pagado_previo - COALESCE(p.importe, 0) - f.importe_ajuste_cierre, 0) saldo,
                   f.importe_ajuste_cierre, f.fecha_ajuste_cierre, f.motivo_ajuste_cierre,
                   f.fecha_vencimiento,
                   (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date - f.fecha_vencimiento dias_desde_vencimiento
            FROM abonos a
            JOIN factura_proveedor f USING (id_factura_proveedor)
            JOIN proveedor pr USING (id_proveedor)
            LEFT JOIN pagos_acumulados p USING (id_factura_proveedor)
            LEFT JOIN conceptos c USING (id_factura_proveedor)
            LEFT JOIN descripcion_factura_historica h USING (id_factura_proveedor)
            LEFT JOIN consumo_mechita cm USING (id_factura_proveedor)
            LEFT JOIN prestamo_mechita m USING (id_factura_proveedor)
            WHERE f.estado = 'REGISTRADA'
        )
        SELECT numero_cheque, fecha_pago::text, id_proveedor, proveedor, SUM(importe)::text importe,
               NULL::int id_prestamo,
               json_agg(json_build_object(
                   'id_factura', id_factura_proveedor, 'numero_factura', numero_factura,
                   'mes_origen', mes_origen, 'fecha_emision', fecha_emision, 'total', total::text, 'abono', importe::text,
                   'saldo', saldo::text, 'fecha_vencimiento', fecha_vencimiento, 'conceptos', COALESCE(conceptos, '[]'::json),
                   'importe_ajuste_cierre', importe_ajuste_cierre::text, 'fecha_ajuste_cierre', fecha_ajuste_cierre,
                   'motivo_ajuste_cierre', motivo_ajuste_cierre,
                   'pagado_previo', importe_pagado_previo::text, 'historial', historial,
                   'dias_atraso', CASE WHEN saldo > 0 THEN GREATEST(dias_desde_vencimiento, 0) END
               ) ORDER BY mes_origen, numero_factura, id_factura_proveedor) facturas
        FROM detalle
        GROUP BY numero_cheque, fecha_pago, id_proveedor, proveedor
        UNION ALL
        SELECT numero_cheque,fecha::text,NULL::int,persona || ' · ' || movimiento,monto::text,id_prestamo,'[]'::json
        FROM flujo_prestamo WHERE NOT entrada AND numero_cheque IS NOT NULL AND fecha BETWEEN $1 AND $2
        ORDER BY fecha_pago, proveedor, numero_cheque, id_proveedor
    `, [fecha_desde, fecha_hasta]);
    return rows;
}

module.exports = { listar, listarMeses };
