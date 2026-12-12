const pool = require('../config/database');

// Cada origen se agrega por separado: los pagos no multiplican facturas ni costos.
const mensual = async ({ fecha_desde, fecha_hasta }, client = pool) => {
    const result = await client.query(`
        WITH produccion AS (
            SELECT g.id_gasolinera, g.nombre gasolinera, count(DISTINCT v.id_viaje)::int viajes,
                count(*)::int entregas, sum(d.galones) galones, sum(d.valor_transporte) ingresos
            FROM viaje v JOIN detalle_viaje d USING(id_viaje) JOIN gasolinera g USING(id_gasolinera)
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
            GROUP BY g.id_gasolinera,g.nombre
        ), pagos_mes AS (
            SELECT pr.id_proveedor, pr.nombre proveedor, m.tipo_prestamo_mechita, p.monto
            FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor) JOIN proveedor pr USING(id_proveedor)
            LEFT JOIN prestamo_mechita m USING(id_factura_proveedor)
            WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date
        ), proveedores AS (
            SELECT id_proveedor, CASE tipo_prestamo_mechita WHEN 'SUELDOS' THEN 'Mechita · Sueldos'
                WHEN 'OTROS' THEN 'Mechita · Otros préstamos' ELSE proveedor END proveedor,
                SUM(monto) importe
            FROM pagos_mes GROUP BY id_proveedor, proveedor, tipo_prestamo_mechita
        ), sueldos_periodo AS (
            SELECT COALESCE(SUM(f.total),0) sueldos_por_pagar,
                COALESCE(SUM(f.importe_pagado_previo+COALESCE(p.monto,0)),0) sueldos_pagados
            FROM factura_proveedor f JOIN prestamo_mechita m USING(id_factura_proveedor)
            LEFT JOIN LATERAL (
                SELECT SUM(monto) monto FROM pago_proveedor
                WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO'
            ) p ON true
            WHERE f.estado='REGISTRADA' AND m.tipo_prestamo_mechita='SUELDOS' AND m.mes_sueldos=$1::date
        ), gastos AS (
            SELECT *,tipo origen FROM costo_real_operativo
            WHERE fecha BETWEEN $1::date AND $2::date
        ), conceptos AS (
            SELECT 1 orden, 'Viáticos resueltos' concepto, COALESCE(SUM(monto),0) importe FROM gastos WHERE origen='VIATICO'
            UNION ALL SELECT 2, 'Mechita · Fondos pagados para sueldos', COALESCE(SUM(monto),0) FROM pagos_mes WHERE tipo_prestamo_mechita='SUELDOS'
            UNION ALL SELECT 3, 'Combustible adquirido', COALESCE(SUM(monto),0) FROM gastos WHERE origen='COMBUSTIBLE'
            UNION ALL SELECT 4, 'Peajes registrados', COALESCE(SUM(monto),0) FROM gastos WHERE origen='PEAJE'
            UNION ALL SELECT 5, 'Gastos adicionales', COALESCE(SUM(monto),0) FROM gastos WHERE origen='OPERATIVO'
            UNION ALL SELECT 6, 'Mantenimientos y reparaciones', COALESCE(SUM(monto),0) FROM mantenimiento
                WHERE estado='REGISTRADO' AND fecha_inicio >= $1::date AND fecha_inicio < $2::date+1
        ), ingresos AS (
            SELECT COUNT(*)::int cantidad_viajes, COALESCE(SUM(d.valor),0) ingresos_viajes
            FROM viaje v
            LEFT JOIN LATERAL (
                SELECT SUM(valor_transporte) valor FROM detalle_viaje WHERE id_viaje=v.id_viaje
            ) d ON true
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
        ), caja AS (
            SELECT (SELECT COALESCE(SUM(p.monto),0) FROM pago p JOIN factura f USING(id_factura)
                WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date) cobros,
                (SELECT COALESCE(SUM(monto),0) FROM desembolso_directo WHERE fecha BETWEEN $1::date AND $2::date) gastos_pagados,
                (SELECT COALESCE(SUM(monto),0) FROM pagos_mes) pagos_proveedores
        ), cobertura AS (
            SELECT (SELECT COUNT(*)::int FROM chofer WHERE fecha_inicio_trabajo IS NULL) choferes_sin_fecha,
                (SELECT COUNT(*)::int FROM chofer_periodos_trabajo c CROSS JOIN LATERAL generate_series(
                    GREATEST(c.fecha_inicio,$1::date),
                    LEAST(COALESCE(c.fecha_fin,$2::date),$2::date,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date-1), interval '1 day') d(fecha)
                 WHERE NOT EXISTS (
                    SELECT 1 FROM remuneracion_chofer r WHERE r.id_chofer=c.id_chofer AND r.fecha=d.fecha::date)) dias_pendientes
        )
        SELECT i.*, c.*, cobertura.*, sueldos_periodo.*,
            (SELECT COALESCE(SUM(total),0) FROM remuneracion_chofer WHERE fecha BETWEEN $1::date AND $2::date) sueldos_estimados,
            (SELECT count(*)::int FROM viaje v WHERE (v.estado='REGISTRADO' OR v.conservar_costos) AND v.fecha_inicio BETWEEN $1::date AND $2::date AND NOT EXISTS(SELECT 1 FROM costo_viaje cv WHERE cv.id_viaje=v.id_viaje AND cv.tipo_costo='COMBUSTIBLE')) combustibles_pendientes_estimacion,
            COALESCE((SELECT sum(galones) FROM produccion),0) galones,
            COALESCE((SELECT json_agg(produccion ORDER BY ingresos DESC,gasolinera) FROM produccion),'[]') produccion,
            COALESCE((SELECT json_agg(proveedores ORDER BY importe DESC,proveedor) FROM proveedores),'[]') proveedores, (SELECT SUM(importe) FROM conceptos) total_costos,
            i.ingresos_viajes-(SELECT SUM(importe) FROM conceptos) resultado,
            c.gastos_pagados+c.pagos_proveedores desembolsos,
            c.cobros-c.gastos_pagados-c.pagos_proveedores flujo_registrado,
            (SELECT json_agg(json_build_object('concepto',concepto,'importe',importe::text) ORDER BY orden) FROM conceptos) conceptos,
            to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI:SS') generado_en,
            ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date-1)::text remuneraciones_hasta
        FROM ingresos i CROSS JOIN caja c CROSS JOIN cobertura CROSS JOIN sueldos_periodo
    `, [fecha_desde, fecha_hasta]);
    return { fecha_desde, fecha_hasta, ...result.rows[0] };
};

const cuentasPorCobrar = async (client = pool, { fecha_desde = null, fecha_hasta = null } = {}) => {
    const result = await client.query(`
        WITH facturas_periodo AS (
            SELECT f.id_factura, f.numero_factura, f.fecha_emision::text, f.fecha_vencimiento::text,
                e.id_empresa, e.nombre empresa, f.historico,f.importe_pagado_previo,f.archivo_origen,f.hoja_origen,f.fila_origen,f.valor_neto,
                COALESCE((SELECT json_agg(json_build_object('fecha',p2.fecha_pago::text,'importe',p2.monto::text,
                    'comprobante',p2.numero_comprobante,'estado',p2.estado) ORDER BY p2.fecha_pago)
                    FROM pago p2 WHERE p2.id_factura=f.id_factura),'[]') cobros,
                COALESCE((SELECT json_agg(json_build_object('id_liquidacion',l.id_liquidacion,'gasolinera',g.nombre,
                    'desde',l.periodo_inicio::text,'hasta',l.periodo_fin::text,'total',l.total_liquidacion::text) ORDER BY g.nombre,l.id_liquidacion)
                    FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion) JOIN gasolinera g USING(id_gasolinera)
                    WHERE fl.id_factura=f.id_factura),'[]') liquidaciones, (f.importe_pagado_previo+COALESCE(p.cobrado,0)) cobrado,
                f.valor_neto-(f.importe_pagado_previo+COALESCE(p.cobrado,0)) saldo,
                COALESCE(f.fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,false)
                    AND f.valor_neto>(f.importe_pagado_previo+COALESCE(p.cobrado,0)) vencida
            FROM factura f JOIN empresa e USING(id_empresa)
            LEFT JOIN LATERAL (SELECT SUM(monto) cobrado FROM pago WHERE id_factura=f.id_factura AND estado='REGISTRADO') p ON true
            WHERE ($1::date IS NULL OR f.fecha_emision BETWEEN $1::date AND $2::date)
                AND f.estado='REGISTRADA'
        ), clientes AS (
            SELECT id_empresa, empresa, COUNT(*)::int cantidad_facturas,
                SUM(valor_neto)::text neto_facturas, SUM(cobrado)::text cobrado,
                SUM(saldo)::text saldo, COALESCE(SUM(saldo) FILTER(WHERE vencida),0)::text vencido,
                json_agg(json_build_object('id_factura',id_factura,'numero_factura',numero_factura,
                    'fecha_emision',fecha_emision,'fecha_vencimiento',fecha_vencimiento,'valor_neto',valor_neto::text,
                    'historico',historico,'importe_pagado_previo',importe_pagado_previo::text,'archivo_origen',archivo_origen,'hoja_origen',hoja_origen,'fila_origen',fila_origen,'cobros',cobros,'liquidaciones',liquidaciones,'cobrado',cobrado::text,'saldo',saldo::text,'vencida',vencida) ORDER BY fecha_emision,id_factura) facturas
            FROM facturas_periodo GROUP BY id_empresa,empresa
        ) SELECT COALESCE((SELECT SUM(saldo) FROM facturas_periodo),0) total_pendiente,
            COALESCE((SELECT SUM(cobrado) FROM facturas_periodo),0) total_abonado,
            COALESCE((SELECT SUM(valor_neto) FROM facturas_periodo),0) total_neto,
            COALESCE((SELECT SUM(saldo) FROM facturas_periodo WHERE vencida),0) total_vencido,
            (SELECT COUNT(*)::int FROM facturas_periodo WHERE saldo>0) cantidad_facturas,
            (SELECT COUNT(*)::int FROM facturas_periodo) cantidad_facturas_periodo,
            (SELECT COUNT(*)::int FROM clientes WHERE saldo::numeric>0) cantidad_clientes,
            COALESCE((SELECT json_agg(clientes ORDER BY saldo::numeric DESC,empresa) FROM clientes),'[]') clientes,
            to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI:SS') generado_en
    `, [fecha_desde, fecha_hasta]);
    const resumen = result.rows[0];
    if (!resumen) return null;
    const { rows: [catalogo] } = await client.query(
        "SELECT to_regclass('saldo_favor_cliente_historico') IS NOT NULL disponible");
    resumen.saldos_a_favor = catalogo.disponible ? (await client.query(`
        SELECT e.id_empresa, e.nombre empresa, SUM(s.monto)::text importe
        FROM saldo_favor_cliente_historico s JOIN pago p USING(id_pago)
        JOIN factura f USING(id_factura) JOIN empresa e USING(id_empresa)
        WHERE p.estado='REGISTRADO' AND f.estado='REGISTRADA'
            AND ($1::date IS NULL OR f.fecha_emision BETWEEN $1::date AND $2::date)
        GROUP BY e.id_empresa, e.nombre ORDER BY e.nombre
    `, [fecha_desde, fecha_hasta])).rows : [];
    return resumen;
};

async function saldosAlCierre({ fecha_desde, fecha_hasta }, client = pool) {
    const { rows: [saldos] } = await client.query(`
        WITH documentos AS (
            SELECT 'cliente' tipo, f.valor_neto total, f.importe_pagado_previo previo, f.fecha_corte,
                COALESCE(p.importe,0) abonos
            FROM factura f
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe FROM pago
                WHERE id_factura=f.id_factura AND fecha_pago <= $2::date
                    AND (estado='REGISTRADO' OR fecha_anulacion >= $2::date+1)
            ) p ON true
            WHERE f.fecha_emision BETWEEN $1::date AND $2::date
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= $2::date+1)
            UNION ALL
            SELECT 'proveedor', f.total, f.importe_pagado_previo, f.fecha_corte, COALESCE(p.importe,0)
            FROM factura_proveedor f
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe FROM pago_proveedor
                WHERE id_factura_proveedor=f.id_factura_proveedor AND fecha_pago <= $2::date
                    AND (estado='REGISTRADO' OR fecha_anulacion >= $2::date+1)
            ) p ON true
            WHERE f.fecha_emision BETWEEN $1::date AND $2::date
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= $2::date+1)
        ), limites AS (
            SELECT tipo, total, LEAST(total,abonos+previo) pagado_max,
                LEAST(total,abonos+CASE WHEN fecha_corte <= $2::date+1 THEN previo ELSE 0 END) pagado_min
            FROM documentos
        ) SELECT
            COALESCE(SUM(total-pagado_max) FILTER (WHERE tipo='cliente'),0) cobros_pendientes,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='cliente'),0) cobros_inciertos,
            COALESCE(SUM(total) FILTER (WHERE tipo='proveedor'),0) proveedores_total_cierre,
            COALESCE(SUM(pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_pagado_cierre,
            COALESCE(SUM(total-pagado_max) FILTER (WHERE tipo='proveedor'),0) proveedores_pendiente_cierre,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_inciertos
        FROM limites
    `, [fecha_desde, fecha_hasta]);
    return saldos;
}

module.exports = { mensual, cuentasPorCobrar, saldosAlCierre };
