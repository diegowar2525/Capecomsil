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
        ), proveedores AS (
            SELECT pr.id_proveedor,pr.nombre proveedor,sum(p.monto) importe
            FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor) JOIN proveedor pr USING(id_proveedor)
            WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date
            GROUP BY pr.id_proveedor,pr.nombre
        ), gastos AS (
            SELECT *,tipo origen FROM costo_real_operativo
            WHERE fecha BETWEEN $1::date AND $2::date
        ), conceptos AS (
            SELECT 1 orden, 'Viáticos resueltos' concepto, COALESCE(SUM(monto),0) importe FROM gastos WHERE origen='VIATICO'
            UNION ALL SELECT 2, 'Remuneraciones calculadas', COALESCE(SUM(total),0) FROM remuneracion_chofer WHERE fecha BETWEEN $1::date AND $2::date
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
                (SELECT COALESCE(SUM(p.monto),0) FROM pago_proveedor p JOIN factura_proveedor f USING(id_factura_proveedor)
                WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date) pagos_proveedores
        ), cobertura AS (
            SELECT (SELECT COUNT(*)::int FROM chofer WHERE fecha_inicio_trabajo IS NULL) choferes_sin_fecha,
                (SELECT COUNT(*)::int FROM chofer c CROSS JOIN LATERAL generate_series(
                    GREATEST(c.fecha_inicio_trabajo,$1::date),
                    LEAST(COALESCE(c.fecha_fin_trabajo,$2::date),$2::date,(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date-1), interval '1 day') d(fecha)
                 WHERE c.fecha_inicio_trabajo IS NOT NULL AND NOT EXISTS (
                    SELECT 1 FROM remuneracion_chofer r WHERE r.id_chofer=c.id_chofer AND r.fecha=d.fecha::date)) dias_pendientes
        )
        SELECT i.*, c.*, cobertura.*,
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
        FROM ingresos i CROSS JOIN caja c CROSS JOIN cobertura
    `, [fecha_desde, fecha_hasta]);
    return { fecha_desde, fecha_hasta, ...result.rows[0] };
};

const cuentasPorCobrar = async (client = pool, { fecha_desde = null, fecha_hasta = null } = {}) => {
    const result = await client.query(`
        WITH pendientes AS (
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
                COALESCE(f.fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,false) vencida
            FROM factura f JOIN empresa e USING(id_empresa)
            LEFT JOIN LATERAL (SELECT SUM(monto) cobrado FROM pago WHERE id_factura=f.id_factura AND estado='REGISTRADO') p ON true
            WHERE ($1::date IS NULL OR f.fecha_emision BETWEEN $1::date AND $2::date)
                AND f.estado<>'ANULADA' AND f.valor_neto>(f.importe_pagado_previo+COALESCE(p.cobrado,0))
        ), clientes AS (
            SELECT id_empresa, empresa, COUNT(*)::int cantidad_facturas,
                SUM(valor_neto)::text neto_facturas_pendientes, SUM(cobrado)::text cobrado,
                SUM(saldo)::text saldo, COALESCE(SUM(saldo) FILTER(WHERE vencida),0)::text vencido,
                json_agg(json_build_object('id_factura',id_factura,'numero_factura',numero_factura,
                    'fecha_emision',fecha_emision,'fecha_vencimiento',fecha_vencimiento,'valor_neto',valor_neto::text,
                    'historico',historico,'importe_pagado_previo',importe_pagado_previo::text,'archivo_origen',archivo_origen,'hoja_origen',hoja_origen,'fila_origen',fila_origen,'cobros',cobros,'liquidaciones',liquidaciones,'cobrado',cobrado::text,'saldo',saldo::text,'vencida',vencida) ORDER BY fecha_emision,id_factura) facturas
            FROM pendientes GROUP BY id_empresa,empresa
        ) SELECT COALESCE((SELECT SUM(saldo) FROM pendientes),0) total_pendiente,
            COALESCE((SELECT SUM(saldo) FROM pendientes WHERE vencida),0) total_vencido,
            (SELECT COUNT(*)::int FROM pendientes) cantidad_facturas,
            (SELECT COUNT(*)::int FROM clientes) cantidad_clientes,
            COALESCE((SELECT json_agg(clientes ORDER BY saldo::numeric DESC,empresa) FROM clientes),'[]') clientes,
            to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI:SS') generado_en
    `, [fecha_desde, fecha_hasta]);
    return result.rows[0] ?? null;
};

module.exports = { mensual, cuentasPorCobrar };
