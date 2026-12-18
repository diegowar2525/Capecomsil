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
            SELECT pr.id_proveedor, pr.nombre proveedor, m.tipo_prestamo_mechita, p.monto,
                CASE WHEN m.tipo_prestamo_mechita='SUELDOS' THEN COALESCE(m.mes_sueldos,f.fecha_emision)
                    ELSE f.fecha_emision END fecha_obligacion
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
        ), anticipos AS (
            SELECT COALESCE(SUM(monto),0) importe FROM movimiento_financiero_historico
            WHERE concepto='ANTICIPO_SUELDO' AND numero_cheque IS NULL
                AND fecha BETWEEN $1::date AND $2::date
        ), conceptos AS (
            SELECT 1 orden, 'Viáticos resueltos' concepto, COALESCE(SUM(monto),0) importe FROM gastos WHERE origen='VIATICO'
            UNION ALL SELECT 2, 'Sueldo extra', COALESCE(SUM(importe_adicional),0) FROM remuneracion_chofer
                WHERE fecha BETWEEN $1::date AND $2::date
            UNION ALL SELECT 3, 'Combustible adquirido', COALESCE(SUM(monto),0) FROM gastos WHERE origen='COMBUSTIBLE'
            UNION ALL SELECT 4, 'Peajes registrados', COALESCE(SUM(monto),0) FROM gastos WHERE origen='PEAJE'
            UNION ALL SELECT 5, 'Gastos adicionales', COALESCE(SUM(monto),0) FROM gastos WHERE origen='OPERATIVO'
            UNION ALL SELECT 6, 'Mantenimientos y reparaciones', COALESCE(SUM(monto),0) FROM mantenimiento
                WHERE estado='REGISTRADO' AND fecha_inicio >= $1::date AND fecha_inicio < $2::date+1
            UNION ALL SELECT 7, 'Anticipos de sueldo', importe FROM anticipos
        ), ingresos AS (
            SELECT COUNT(*)::int cantidad_viajes, COALESCE(SUM(d.valor),0) ingresos_viajes
            FROM viaje v
            LEFT JOIN LATERAL (
                SELECT SUM(valor_transporte) valor FROM detalle_viaje WHERE id_viaje=v.id_viaje
            ) d ON true
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
        ), cobros_factura AS (
            SELECT f.id_factura, f.fecha_emision, to_jsonb(f)->'renglones' renglones, SUM(p.monto) importe
            FROM pago p JOIN factura f USING(id_factura)
            WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date
            GROUP BY f.id_factura, f.fecha_emision, to_jsonb(f)->'renglones'
        ), cobros_periodo AS (
            SELECT COALESCE(r.desde, l.desde, (to_jsonb(fuente)->>'ajuste_transporte_desde')::date, fuente.mes_servicio, date_trunc('month', c.fecha_emision)::date) desde,
                COALESCE(r.hasta, l.hasta, fuente.mes_servicio, date_trunc('month', c.fecha_emision)::date) hasta,
                c.importe
            FROM cobros_factura c
            LEFT JOIN factura_periodo_fuente fuente USING(id_factura)
            LEFT JOIN LATERAL (
                SELECT MIN((x->>'mes_desde')::date) desde, MAX((x->>'mes_hasta')::date) hasta
                FROM jsonb_array_elements(NULLIF(c.renglones,'null'::jsonb)) x
            ) r ON true
            LEFT JOIN LATERAL (
                SELECT MIN(date_trunc('month', li.periodo_inicio)::date) desde,
                    MAX(date_trunc('month', li.periodo_fin)::date) hasta
                FROM factura_liquidacion_consulta fl JOIN liquidacion li USING(id_liquidacion)
                WHERE fl.id_factura=c.id_factura AND fl.vigente
            ) l ON true
        ), cobros_por_mes_servicio AS (
            SELECT to_char(desde,'YYYY-MM') desde, to_char(hasta,'YYYY-MM') hasta, SUM(importe) importe
            FROM cobros_periodo GROUP BY cobros_periodo.desde, cobros_periodo.hasta
        ), pagos_por_mes_anterior AS (
            SELECT to_char(fecha_obligacion, 'YYYY-MM') mes, SUM(monto) importe
            FROM pagos_mes WHERE fecha_obligacion < $1::date
            GROUP BY to_char(fecha_obligacion, 'YYYY-MM')
        ), caja AS (
            SELECT (SELECT COALESCE(SUM(importe),0) FROM cobros_factura) cobros,
                (SELECT COALESCE(SUM(monto),0) FROM desembolso_directo WHERE fecha BETWEEN $1::date AND $2::date)
                + (SELECT COALESCE(SUM(l.monto),0) FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
                    WHERE l.estado='REGISTRADO' AND r.estado='VIGENTE' AND r.id_factura_proveedor IS NOT NULL
                      AND l.origen ~ '^CIERRE:(PEAJE|VIATICO|VIATICO-GASTO):' AND l.fecha BETWEEN $1::date AND $2::date) gastos_pagados,
                (SELECT importe FROM anticipos) anticipos_sueldo,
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
            COALESCE((SELECT json_agg(cobros_por_mes_servicio ORDER BY desde, hasta)
                FROM cobros_por_mes_servicio),'[]') cobros_por_mes_servicio,
            COALESCE((SELECT json_agg(pagos_por_mes_anterior ORDER BY mes)
                FROM pagos_por_mes_anterior),'[]') pagos_por_mes_anterior,
            c.gastos_pagados+c.anticipos_sueldo+c.pagos_proveedores desembolsos,
            c.cobros-c.gastos_pagados-c.anticipos_sueldo-c.pagos_proveedores flujo_registrado,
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
                    'desde',l.periodo_inicio::text,'hasta',l.periodo_fin::text,'total',l.total_liquidacion::text,
                    'conciliacion_historica',fl.conciliacion_historica,'cliente_documento',fl.cliente_documento,
                    'id_grupo',fl.id_grupo,'diferencia_neta',fl.diferencia_neta) ORDER BY g.nombre,l.id_liquidacion)
                    FROM factura_liquidacion_consulta fl JOIN liquidacion l USING(id_liquidacion) JOIN gasolinera g USING(id_gasolinera)
                    WHERE fl.id_factura=f.id_factura),'[]') liquidaciones, (f.importe_pagado_previo+COALESCE(p.cobrado,0)) cobrado,
                f.valor_neto-f.importe_ajuste_cierre-(f.importe_pagado_previo+COALESCE(p.cobrado,0)) saldo,
                COALESCE(f.fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,false)
                    AND f.valor_neto>f.importe_ajuste_cierre+f.importe_pagado_previo+COALESCE(p.cobrado,0) vencida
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
        WITH corte_vencidos AS (
            SELECT LEAST($2::date, (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date) fecha
        ), vencidos AS (
            SELECT GREATEST(f.valor_neto - COALESCE(p.importe,0) - f.importe_pagado_previo - a.ajuste,0) saldo_min,
                GREATEST(f.valor_neto - COALESCE(p.importe,0) - a.ajuste -
                    CASE WHEN f.fecha_corte <= corte.fecha + 1 THEN f.importe_pagado_previo ELSE 0 END,0) saldo_max
            FROM factura f CROSS JOIN corte_vencidos corte
            CROSS JOIN LATERAL (SELECT CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= corte.fecha
                THEN f.importe_ajuste_cierre ELSE 0 END ajuste) a
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe FROM pago
                WHERE id_factura=f.id_factura AND fecha_pago <= corte.fecha
                    AND (estado='REGISTRADO' OR fecha_anulacion >= corte.fecha + 1)
            ) p ON true
            WHERE f.fecha_emision <= corte.fecha AND f.fecha_vencimiento < corte.fecha
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= corte.fecha + 1)
        ), documentos AS (
            SELECT 'cliente' tipo, f.valor_neto total, f.importe_pagado_previo previo, f.fecha_corte,
                COALESCE(p.importe,0) abonos, NULL::integer id_proveedor, NULL::text proveedor,
                NULL::text tipo_prestamo_mechita,
                CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= $2::date
                     THEN f.importe_ajuste_cierre ELSE 0 END ajuste
            FROM factura f
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe FROM pago
                WHERE id_factura=f.id_factura AND fecha_pago <= $2::date
                    AND (estado='REGISTRADO' OR fecha_anulacion >= $2::date+1)
            ) p ON true
            WHERE f.fecha_emision BETWEEN $1::date AND $2::date
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= $2::date+1)
            UNION ALL
            SELECT 'proveedor', f.total, f.importe_pagado_previo, f.fecha_corte, COALESCE(p.importe,0),
                f.id_proveedor, pr.nombre, m.tipo_prestamo_mechita,
                CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= $2::date
                     THEN f.importe_ajuste_cierre ELSE 0 END
            FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
            LEFT JOIN prestamo_mechita m USING(id_factura_proveedor)
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe FROM pago_proveedor
                WHERE id_factura_proveedor=f.id_factura_proveedor AND fecha_pago <= $2::date
                    AND (estado='REGISTRADO' OR fecha_anulacion >= $2::date+1)
            ) p ON true
            WHERE CASE WHEN m.tipo_prestamo_mechita='SUELDOS' THEN COALESCE(m.mes_sueldos,f.fecha_emision)
                       ELSE f.fecha_emision END BETWEEN $1::date AND $2::date
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= $2::date+1)
        ), limites AS (
            SELECT tipo, id_proveedor, proveedor, tipo_prestamo_mechita, total, ajuste,
                LEAST(total,abonos+previo) pagado_max,
                LEAST(total,abonos+CASE WHEN fecha_corte <= $2::date+1 THEN previo ELSE 0 END) pagado_min
            FROM documentos
        ), desglose_proveedores AS (
            SELECT id_proveedor, tipo_prestamo_mechita,
                CASE tipo_prestamo_mechita WHEN 'SUELDOS' THEN 'Mechita · Sueldos'
                    WHEN 'OTROS' THEN 'Mechita · Otros préstamos' ELSE proveedor END proveedor,
                SUM(total) total, SUM(pagado_min) pagado, SUM(total-pagado_max-ajuste) pendiente,
                SUM(pagado_max-pagado_min) incierto
            FROM limites WHERE tipo='proveedor'
            GROUP BY id_proveedor, proveedor, tipo_prestamo_mechita
        ) SELECT
            (SELECT COALESCE(SUM(saldo_min),0) FROM vencidos) vencido_al_corte,
            (SELECT COALESCE(SUM(saldo_max-saldo_min),0) FROM vencidos) vencido_incierto,
            COALESCE(SUM(total-pagado_max-ajuste) FILTER (WHERE tipo='cliente'),0) cobros_pendientes,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='cliente'),0) cobros_inciertos,
            COALESCE(SUM(total) FILTER (WHERE tipo='proveedor'),0) proveedores_total_cierre,
            COALESCE(SUM(pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_pagado_cierre,
            COALESCE(SUM(total-pagado_max-ajuste) FILTER (WHERE tipo='proveedor'),0) proveedores_pendiente_cierre,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_inciertos,
            COALESCE((SELECT json_agg(d ORDER BY d.total DESC, d.proveedor, d.id_proveedor)
                FROM desglose_proveedores d),'[]') proveedores_al_cierre
        FROM limites
    `, [fecha_desde, fecha_hasta]);
    return saldos;
}

async function facturacionAlCierre({ fecha_desde, fecha_hasta }, client = pool) {
    const { rows } = await client.query(`
        WITH liquidaciones_facturadas AS (
            SELECT f.id_factura, l.id_liquidacion, l.id_gasolinera, fl.id_grupo, fl.diferencia_neta,
                date_trunc('month',l.periodo_inicio)::date mes_servicio
            FROM factura f JOIN factura_liquidacion_consulta fl USING(id_factura)
            JOIN liquidacion l USING(id_liquidacion)
            WHERE fl.vigente OR f.fecha_anulacion >= $2::date+1
        ), periodos AS (
            SELECT id_factura, MIN(mes_servicio) mes_servicio, MAX(id_grupo) id_grupo,
                MAX(diferencia_neta) diferencia_neta,
                BOOL_OR(mes_servicio BETWEEN $1::date AND $2::date) visible
            FROM liquidaciones_facturadas GROUP BY id_factura
        ), facturas AS (
            SELECT f.id_factura, f.id_empresa, f.numero_factura, f.fecha_emision::text,
                c.fecha_ultimo_cobro,
                fuente.gasolinera_documento, p.id_factura IS NOT NULL vinculada, p.id_grupo, p.diferencia_neta,
                p.id_factura IS NULL AND COALESCE((to_jsonb(fuente)->>'servicio_sin_viajes')::boolean,false) servicio_sin_viajes,
                (to_jsonb(fuente)->>'ajuste_transporte_desde')::date ajuste_transporte_desde,
                COALESCE(r.mes,p.mes_servicio,fuente.mes_servicio,date_trunc('month',f.fecha_emision)::date) mes_servicio,
                COALESCE(r.mes,p.mes_servicio,fuente.mes_servicio,date_trunc('month',f.fecha_emision)::date) BETWEEN $1::date AND $2::date principal,
                COALESCE(r.importe,f.valor_neto) total_cobrable,
                COALESCE(r.importe+r.retencion,f.subtotal) subtotal_factura,
                COALESCE(r.retencion,f.retencion) retencion,
                COALESCE(r.ajuste,base.ajuste) ajuste,
                COALESCE(r.cobrado,base.cobrado) total_cobrado,
                COALESCE(r.cobrado_max,base.cobrado_max) cobrado_max
            FROM factura f
            LEFT JOIN periodos p USING(id_factura)
            LEFT JOIN factura_periodo_fuente fuente USING(id_factura)
            CROSS JOIN LATERAL (
                SELECT COALESCE(f.fecha_vencimiento, (f.fecha_emision + interval '1 month')::date) fecha_vencimiento
            ) plazo
            LEFT JOIN LATERAL (
                SELECT SUM(p.monto) abonos, MAX(p.fecha_pago)::text fecha_ultimo_cobro FROM pago p
                WHERE p.id_factura=f.id_factura AND p.fecha_pago <= plazo.fecha_vencimiento
                    AND (p.estado='REGISTRADO' OR p.fecha_anulacion >= plazo.fecha_vencimiento+1)
            ) c ON true
            CROSS JOIN LATERAL (
                SELECT CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= plazo.fecha_vencimiento
                    THEN f.importe_ajuste_cierre ELSE 0 END ajuste,
                    LEAST(f.valor_neto, COALESCE(c.abonos,0)+CASE WHEN f.fecha_corte <= plazo.fecha_vencimiento+1
                        THEN f.importe_pagado_previo ELSE 0 END) cobrado,
                    LEAST(f.valor_neto, COALESCE(c.abonos,0)+f.importe_pagado_previo) cobrado_max
            ) base
            LEFT JOIN LATERAL (
                SELECT MIN(mes) mes, SUM(importe) importe, SUM(retencion) retencion,
                    SUM(round(base.ajuste*acumulado/f.valor_neto,2)-round(base.ajuste*(acumulado-importe)/f.valor_neto,2)) ajuste,
                    SUM(round(base.cobrado*acumulado/f.valor_neto,2)-round(base.cobrado*(acumulado-importe)/f.valor_neto,2)) cobrado,
                    SUM(round(base.cobrado_max*acumulado/f.valor_neto,2)-round(base.cobrado_max*(acumulado-importe)/f.valor_neto,2)) cobrado_max
                FROM (
                    SELECT (x->>'mes_hasta')::date mes, (x->>'importe')::numeric importe,
                        COALESCE(l.retencion,0) retencion,
                        SUM((x->>'importe')::numeric) OVER (ORDER BY (x->>'mes_hasta')::date, n) acumulado
                    FROM jsonb_array_elements(NULLIF(to_jsonb(f)->'renglones','null'::jsonb)) WITH ORDINALITY a(x,n)
                    LEFT JOIN liquidacion l ON l.id_liquidacion=(x->>'id_liquidacion')::int
                ) líneas
                WHERE mes BETWEEN $1::date AND $2::date
            ) r ON true
            WHERE (CASE WHEN jsonb_typeof(to_jsonb(f)->'renglones')='array' THEN r.mes IS NOT NULL
                ELSE COALESCE(p.visible, COALESCE(fuente.mes_servicio,date_trunc('month',f.fecha_emision)::date)
                    BETWEEN $1::date AND $2::date) END)
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= $2::date+1)
        ), liquidaciones_mes AS (
            SELECT lf.* FROM liquidaciones_facturadas lf JOIN facturas f USING(id_factura)
            WHERE lf.mes_servicio BETWEEN $1::date AND $2::date
        ), estaciones_facturadas AS (
            SELECT lf.id_factura, MIN(g.id_empresa) id_empresa, MIN(g.id_gasolinera) orden_estacion,
                string_agg(DISTINCT g.nombre, ', ' ORDER BY g.nombre) gasolinera
            FROM liquidaciones_mes lf JOIN gasolinera g USING(id_gasolinera)
            GROUP BY lf.id_factura
        ), factura_por_entrega AS (
            SELECT dl.id_detalle_viaje,
                CASE WHEN COUNT(DISTINCT lf.id_factura)=1
                    OR (COUNT(DISTINCT lf.id_grupo)=1 AND COUNT(lf.id_grupo)=COUNT(*))
                    THEN MIN(lf.id_factura) END id_factura
            FROM liquidaciones_mes lf JOIN detalle_liquidacion dl USING(id_liquidacion)
            GROUP BY dl.id_detalle_viaje
        ), viajes_mes AS (
            SELECT fe.id_factura, CASE WHEN fe.id_factura IS NULL THEN d.id_gasolinera END id_gasolinera,
                COUNT(DISTINCT v.id_viaje)::int viajes, SUM(d.galones) galones
            FROM viaje v JOIN detalle_viaje d USING(id_viaje)
            LEFT JOIN factura_por_entrega fe USING(id_detalle_viaje)
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
            GROUP BY 1,2
        ), desglose AS (
            SELECT f.id_factura, COALESCE(ef.id_empresa, f.id_empresa) id_empresa, ef.orden_estacion,
                COALESCE(ef.gasolinera,f.gasolinera_documento) gasolinera, vm.viajes, vm.galones, f.numero_factura, f.fecha_emision, f.fecha_ultimo_cobro, f.vinculada,
                f.id_grupo, f.diferencia_neta, f.mes_servicio, f.principal,
                f.total_cobrable, f.total_cobrado,
                f.total_cobrable-f.cobrado_max-f.ajuste pendiente,
                f.cobrado_max-f.total_cobrado incierto, f.servicio_sin_viajes, f.ajuste_transporte_desde,
                f.subtotal_factura, f.retencion
            FROM facturas f
            LEFT JOIN estaciones_facturadas ef USING(id_factura)
            LEFT JOIN viajes_mes vm USING(id_factura)
            UNION ALL
            SELECT NULL, g.id_empresa, g.id_gasolinera, g.nombre, vm.viajes, vm.galones, NULL, NULL, NULL, false, NULL, NULL,
                NULL, false, NULL, NULL, NULL, NULL, false, NULL, NULL, NULL
            FROM viajes_mes vm JOIN gasolinera g USING(id_gasolinera)
            WHERE vm.id_factura IS NULL
        )
        SELECT d.id_factura, d.gasolinera, d.viajes, d.galones, d.numero_factura, d.fecha_emision, d.vinculada, d.id_grupo, d.diferencia_neta,
            d.fecha_ultimo_cobro,
            d.total_cobrable, d.total_cobrado, d.pendiente, d.incierto, d.principal, d.servicio_sin_viajes,
            e.nombre empresa, d.subtotal_factura, d.retencion,
            to_char(d.ajuste_transporte_desde,'YYYY-MM') ajuste_transporte_desde,
            to_char(d.mes_servicio,'YYYY-MM') mes_servicio
        FROM desglose d LEFT JOIN empresa e USING(id_empresa)
        ORDER BY e.nombre NULLS LAST, d.id_empresa NULLS LAST, d.orden_estacion NULLS LAST, d.numero_factura NULLS LAST
    `, [fecha_desde, fecha_hasta]);
    return rows;
}

module.exports = { mensual, cuentasPorCobrar, saldosAlCierre, facturacionAlCierre };
