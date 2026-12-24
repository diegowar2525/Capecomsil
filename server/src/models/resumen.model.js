const pool = require('../config/database');

const nombreProveedorResumen = `CASE
    WHEN tipo_prestamo_mechita='SUELDOS' THEN 'Mechita · Sueldos'
    WHEN tipo_prestamo_mechita='CONSUMO_MENSUAL' THEN 'Mechita · Consumo mensual'
    WHEN tipo_prestamo_mechita='OTROS' THEN 'Mechita · Otros'
    WHEN upper(btrim(proveedor))='MECHITA' THEN 'Mechita · Otros'
    ELSE proveedor END`;
// Los comprobantes operativos respaldan el consumo. Solo el remanente de una factura mixta sale por separado.
const costosFacturaMechita = `LEFT JOIN LATERAL (
    SELECT CASE
        WHEN cm.periodo IS NOT NULL OR m.tipo_prestamo_mechita IS NOT NULL THEN 0
        WHEN EXISTS (SELECT FROM abastecimiento_factura a WHERE a.id_factura_proveedor=f.id_factura_proveedor)
          OR EXISTS (SELECT FROM mantenimiento t WHERE t.id_factura_proveedor=f.id_factura_proveedor AND t.estado='REGISTRADO')
        THEN f.total
        ELSE (SELECT sum(importe_real) FROM costo_resolucion cr
            WHERE cr.id_factura_proveedor=f.id_factura_proveedor AND cr.estado='VIGENTE')
        END importe
) r ON true`;

const costosMensuales = `gastos AS (
            -- La vista de costos usa la fecha operativa y las reubicaciones documentadas de comprobantes históricos.
            SELECT *,tipo origen FROM costo_real_operativo
            WHERE fecha BETWEEN $1::date AND $2::date
        ), anticipos AS (
            SELECT COALESCE(SUM(monto),0) importe FROM movimiento_financiero_historico
            WHERE concepto='ANTICIPO_SUELDO' AND numero_cheque IS NULL
                AND fecha BETWEEN $1::date AND $2::date
        ), directos AS (
            SELECT COALESCE(sum(g.monto),0) importe FROM gasto g
            JOIN gasto_documento_origen d USING(id_gasto)
            WHERE d.pago_directo AND g.estado='REGISTRADO' AND g.fecha BETWEEN $1::date AND $2::date
        ), gastos_capecomsil AS (
            SELECT COALESCE(sum(g.monto),0) importe FROM gasto g
            WHERE g.pagado_por='CAPECOMSIL' AND g.estado='REGISTRADO' AND g.fecha BETWEEN $1::date AND $2::date
                AND NOT EXISTS (SELECT FROM gasto_documento_origen d WHERE d.id_gasto=g.id_gasto AND d.pago_directo)
                AND NOT EXISTS (SELECT FROM conciliacion_mechita_origen o WHERE o.id_gasto=g.id_gasto)
        ), financiados AS (
            SELECT p.monto, 'Flete financiado' concepto FROM pago_proveedor p
            JOIN conciliacion_mechita_origen o USING(id_pago_proveedor)
            WHERE p.estado='REGISTRADO' AND p.fecha_pago BETWEEN $1::date AND $2::date
            UNION ALL
            SELECT p.monto, 'Préstamo financiado' FROM flujo_prestamo p
            JOIN conciliacion_mechita_origen o USING(id_prestamo)
            WHERE p.movimiento='Préstamo' AND NOT p.entrada AND p.fecha BETWEEN $1::date AND $2::date
        ), provisional AS (
            SELECT COALESCE(sum(g.monto),0) importe FROM gasto g JOIN conciliacion_mechita_origen o USING(id_gasto)
            WHERE g.estado='REGISTRADO' AND g.fecha BETWEEN $1::date AND $2::date
        ), conceptos AS (
            SELECT 1 orden, 'Viáticos resueltos' concepto, COALESCE(SUM(monto),0) importe FROM gastos WHERE origen='VIATICO'
            UNION ALL SELECT 2, 'Sueldo extra', COALESCE(SUM(importe_adicional),0) FROM remuneracion_chofer
                WHERE fecha BETWEEN $1::date AND $2::date
            UNION ALL SELECT 3, 'Combustible adquirido', COALESCE(SUM(monto),0) FROM gastos WHERE origen='COMBUSTIBLE'
            UNION ALL SELECT 4, 'Peajes registrados', COALESCE(SUM(monto),0) FROM gastos WHERE origen='PEAJE'
            UNION ALL SELECT 5, 'Gastos adicionales', COALESCE(SUM(monto),0)-(SELECT importe FROM directos)-(SELECT importe FROM provisional) FROM gastos WHERE origen='OPERATIVO'
            UNION ALL SELECT 6, 'Mantenimientos y reparaciones', COALESCE(SUM(monto),0) FROM mantenimiento
                WHERE estado='REGISTRADO' AND fecha_inicio >= $1::date AND fecha_inicio < $2::date+1
            UNION ALL SELECT 7, 'Anticipos de sueldo', importe FROM anticipos
            UNION ALL SELECT 8, concepto, sum(monto) FROM financiados GROUP BY concepto
        )`;

// Caja y detalle de proveedores usan los mismos abonos, con idéntico redondeo por factura.
const movimientosProveedor = `abonos AS (
            SELECT p.*, SUM(p.monto) OVER orden_pago acumulado, array_agg(p.monto) OVER orden_pago historial_importes,
                COALESCE(SUM(p.monto) FILTER (WHERE p.fecha_pago < $1::date) OVER orden_pago,0) abonos_antes_mes
            FROM pago_proveedor p
            WHERE p.estado='REGISTRADO' AND p.fecha_pago <= $2::date
            WINDOW orden_pago AS (
                PARTITION BY p.id_factura_proveedor ORDER BY p.fecha_pago,p.id_pago_proveedor
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            )
        ), documentos AS (
            SELECT p.id_pago_proveedor, f.id_factura_proveedor, p.fecha_pago::text, NULLIF(btrim(p.numero_cheque),'') numero_cheque,
                f.numero_factura, f.fecha_emision::text, p.monto, p.acumulado, p.historial_importes, p.abonos_antes_mes,
                pr.nombre proveedor, f.id_proveedor,
                CASE WHEN cm.periodo IS NOT NULL THEN 'CONSUMO_MENSUAL' ELSE m.tipo_prestamo_mechita END tipo_prestamo_mechita,
                COALESCE(cm.periodo,m.mes_sueldos) periodo,
                f.total valor_factura, LEAST(f.total,COALESCE(r.importe,0)) operativo,
                CASE WHEN f.fecha_corte <= p.fecha_pago+1 THEN f.importe_pagado_previo ELSE 0 END previo,
                CASE WHEN f.fecha_corte <= $1::date THEN f.importe_pagado_previo ELSE 0 END previo_antes_mes,
                CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= p.fecha_pago
                     THEN f.importe_ajuste_cierre ELSE 0 END ajuste
            FROM abonos p JOIN factura_proveedor f USING(id_factura_proveedor) JOIN proveedor pr USING(id_proveedor)
            LEFT JOIN prestamo_mechita m USING(id_factura_proveedor)
            LEFT JOIN consumo_mechita cm USING(id_factura_proveedor)
            ${costosFacturaMechita}
            WHERE p.fecha_pago >= $1::date AND f.estado<>'ANULADA'
                AND NOT EXISTS (SELECT FROM conciliacion_mechita_origen o WHERE o.id_pago_proveedor=p.id_pago_proveedor)
        ), desglose AS (
            SELECT id_pago_proveedor, id_factura_proveedor, id_proveedor, COALESCE(periodo,fecha_emision::date) fecha_obligacion,
                to_char(periodo,'YYYY-MM') periodo_correspondiente, ${nombreProveedorResumen} proveedor, numero_factura,
                fecha_emision, numero_cheque, fecha_pago, valor_factura-operativo total,
                valor_factura, historial_importes, previo pagado_previo, ajuste importe_ajuste_cierre,
                GREATEST(valor_factura-previo-acumulado-ajuste,0) saldo_factura_tras_pago,
                round(abonos_antes_mes*fraccion,2)+round(previo_antes_mes*fraccion,2) abonado_antes_mes,
                round(acumulado*fraccion,2)-round((acumulado-monto)*fraccion,2) pagado,
                round(ajuste*fraccion,2)+round(previo*fraccion,2)-round(previo_antes_mes*fraccion,2) ajustes_saldo,
                GREATEST(valor_factura-operativo-round(acumulado*fraccion,2)
                    -round(previo*fraccion,2)-round(ajuste*fraccion,2),0) saldo_tras_pago
            FROM documentos
            CROSS JOIN LATERAL (SELECT COALESCE((valor_factura-operativo)/NULLIF(valor_factura,0),1) fraccion) proporcion
        )`;

const conciliacionConsumo = `consumo AS (
    SELECT f.numero_factura, f.total facturado, f.importe_ajuste_cierre ajuste,
        f.importe_pagado_previo + COALESCE((SELECT sum(p.monto) FROM pago_proveedor p
            WHERE p.id_factura_proveedor=f.id_factura_proveedor AND p.estado='REGISTRADO'),0) pagado
    FROM consumo_mechita cm JOIN factura_proveedor f USING(id_factura_proveedor)
    WHERE cm.periodo=$1::date AND cm.vigente AND f.estado='REGISTRADA'
), conciliacion AS (
    SELECT (SELECT json_agg(d ORDER BY d.fecha_operativa,d.numero,d.origen) FROM (
            SELECT e.fecha_operativa,e.numero,e.fecha,e.concepto,e.monto,e.origen,e.clave,e.importe_modificado,
                CASE e.concepto
                    WHEN 'EXTRA' THEN (SELECT c.nombre FROM remuneracion_chofer r JOIN chofer c USING(id_chofer) WHERE r.id_remuneracion_chofer=e.origen)
                    WHEN 'GASTO' THEN (SELECT descripcion FROM gasto WHERE id_gasto=e.origen)
                    WHEN 'ANTICIPO' THEN (SELECT beneficiario FROM movimiento_financiero_historico WHERE id_movimiento_financiero_historico=e.origen)
                END descripcion FROM estado_recibo_mechita e
            WHERE fecha_operativa BETWEEN $1::date AND $2::date
        ) d) recibos, t.importe documentado, a.importe provisional, t.importe+a.importe registrado, c.numero_factura, c.facturado, c.pagado, c.ajuste,
        c.facturado-t.importe-a.importe diferencia, CASE WHEN c.numero_factura IS NULL THEN t.importe+a.importe ELSE 0 END pendiente_facturar,
        c.facturado-c.pagado-c.ajuste saldo
    FROM (SELECT sum(importe)-(SELECT importe FROM gastos_capecomsil) importe FROM conceptos) t CROSS JOIN (
        SELECT importe + COALESCE((SELECT sum(importe) FROM ajuste_conciliacion_mechita
            WHERE fecha BETWEEN $1::date AND $2::date),0) importe FROM provisional
    ) a LEFT JOIN consumo c ON true
)`;

async function consumoMensual({fecha_desde,fecha_hasta},client=pool) {
    const {rows} = await client.query(`WITH ${costosMensuales}, ${conciliacionConsumo} SELECT * FROM conciliacion c`,
        [fecha_desde,fecha_hasta]);
    return rows[0];
}

// Cada origen se agrega por separado: los pagos no multiplican facturas ni costos.
const mensual = async ({ fecha_desde, fecha_hasta }, client = pool) => {
    const result = await client.query(`
        WITH prestamos_mes AS (
            SELECT COALESCE(sum(monto) FILTER(WHERE entrada),0) entradas,
                COALESCE(sum(monto) FILTER(WHERE NOT entrada),0) salidas FROM flujo_prestamo fp
            WHERE fecha BETWEEN $1::date AND $2::date
                AND NOT (fp.movimiento='Préstamo' AND EXISTS (
                    SELECT FROM conciliacion_mechita_origen o WHERE o.id_prestamo=fp.id_prestamo))
        ), produccion AS (
            SELECT g.id_gasolinera, g.nombre gasolinera, count(DISTINCT v.id_viaje)::int viajes,
                count(*)::int entregas, sum(d.galones) galones, sum(d.valor_transporte) ingresos
            FROM viaje v JOIN detalle_viaje d USING(id_viaje) JOIN gasolinera g USING(id_gasolinera)
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
            GROUP BY g.id_gasolinera,g.nombre
        ), ${movimientosProveedor}, pagos_mes AS (
            SELECT id_proveedor,proveedor,fecha_obligacion,pagado monto FROM desglose WHERE pagado>0
        ), proveedores AS (
            SELECT id_proveedor,proveedor,SUM(monto) importe FROM pagos_mes GROUP BY id_proveedor,proveedor
        ), sueldos_periodo AS (
            SELECT COALESCE(SUM(f.total),0) sueldos_por_pagar,
                COALESCE(SUM(f.importe_pagado_previo+COALESCE(p.monto,0)),0) sueldos_pagados
            FROM factura_proveedor f JOIN prestamo_mechita m USING(id_factura_proveedor)
            LEFT JOIN LATERAL (
                SELECT SUM(monto) monto FROM pago_proveedor
                WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO'
            ) p ON true
            WHERE f.estado='REGISTRADA' AND m.tipo_prestamo_mechita='SUELDOS' AND m.mes_sueldos=$1::date
        ), ${costosMensuales}, ${conciliacionConsumo}, ingresos AS (
            SELECT COUNT(*)::int cantidad_viajes, COALESCE(SUM(d.valor),0) ingresos_viajes
            FROM viaje v
            LEFT JOIN LATERAL (
                SELECT SUM(valor_transporte) valor FROM detalle_viaje WHERE id_viaje=v.id_viaje
            ) d ON true
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
        ), cobros_factura AS (
            SELECT f.id_factura, SUM(p.monto) importe, MAX(p.fecha_pago) ultimo_cobro,
                json_agg(json_build_object('id_pago',p.id_pago,'fecha',p.fecha_pago::text,
                    'comprobante',p.numero_comprobante,'importe',p.monto::text)
                    ORDER BY p.fecha_pago,p.id_pago) movimientos
            FROM pago p JOIN factura f USING(id_factura)
            WHERE p.estado='REGISTRADO' AND f.estado<>'ANULADA' AND p.fecha_pago BETWEEN $1::date AND $2::date
            GROUP BY f.id_factura
        ), facturas_cobros_mes AS (
            SELECT f.id_factura,e.nombre empresa,f.numero_factura,f.fecha_emision::text,
                f.fecha_emision BETWEEN $1::date AND $2::date emitida_en_mes,
                COALESCE(r.desde,l.desde,(to_jsonb(fuente)->>'ajuste_transporte_desde')::date,fuente.mes_servicio,
                    date_trunc('month',f.fecha_emision)::date) mes_servicio_desde,
                COALESCE(r.hasta,l.hasta,fuente.mes_servicio,date_trunc('month',f.fecha_emision)::date) mes_servicio_hasta,
                f.subtotal valor_factura,f.retencion,f.valor_neto,COALESCE(c.importe,0) cobrado_mes,
                c.ultimo_cobro::text fecha_ultimo_cobro,COALESCE(c.movimientos,'[]') cobros,
                GREATEST(0,saldo.antes_de_previo-CASE WHEN f.fecha_corte <= $2::date+1 THEN f.importe_pagado_previo ELSE 0 END) pendiente,
                CASE WHEN f.fecha_corte > $2::date+1 THEN
                    LEAST(f.importe_pagado_previo,GREATEST(0,saldo.antes_de_previo)) ELSE 0 END saldo_incierto
            FROM factura f JOIN empresa e USING(id_empresa)
            LEFT JOIN cobros_factura c USING(id_factura)
            LEFT JOIN factura_periodo_fuente fuente USING(id_factura)
            LEFT JOIN LATERAL (
                SELECT MIN((x->>'mes_desde')::date) desde, MAX((x->>'mes_hasta')::date) hasta
                FROM jsonb_array_elements(NULLIF(to_jsonb(f)->'renglones','null'::jsonb)) x
            ) r ON true
            LEFT JOIN LATERAL (
                SELECT MIN(date_trunc('month', li.periodo_inicio)::date) desde,
                    MAX(date_trunc('month', li.periodo_fin)::date) hasta
                FROM factura_liquidacion_consulta fl JOIN liquidacion li USING(id_liquidacion)
                WHERE fl.id_factura=f.id_factura AND fl.vigente
            ) l ON true
            CROSS JOIN LATERAL (
                SELECT f.valor_neto-COALESCE(SUM(p.monto),0)
                    -CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= $2::date
                        THEN f.importe_ajuste_cierre ELSE 0 END antes_de_previo
                FROM pago p WHERE p.id_factura=f.id_factura AND p.fecha_pago <= $2::date
                    AND (p.estado='REGISTRADO' OR p.fecha_anulacion >= $2::date+1)
            ) saldo
            WHERE f.estado<>'ANULADA' AND (c.id_factura IS NOT NULL OR f.fecha_emision BETWEEN $1::date AND $2::date)
        ), cobros_por_mes_servicio AS (
            SELECT to_char(mes_servicio_desde,'YYYY-MM') desde,to_char(mes_servicio_hasta,'YYYY-MM') hasta,SUM(cobrado_mes) importe
            FROM facturas_cobros_mes WHERE fecha_ultimo_cobro IS NOT NULL GROUP BY mes_servicio_desde,mes_servicio_hasta
        ), pagos_por_mes_anterior AS (
            SELECT to_char(fecha_obligacion, 'YYYY-MM') mes, SUM(monto) importe
            FROM pagos_mes WHERE fecha_obligacion < $1::date
            GROUP BY to_char(fecha_obligacion, 'YYYY-MM')
        ), caja AS (
            SELECT (SELECT COALESCE(SUM(importe),0) FROM cobros_factura) cobros,
                0::numeric(14,2) gastos_pagados,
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
            (SELECT SUM(importe) FROM conceptos)+(SELECT importe FROM directos)+(SELECT importe FROM provisional)
                -COALESCE((SELECT sum(monto) FROM financiados WHERE concepto='Préstamo financiado'),0) costos_globales,
            i.ingresos_viajes-(SELECT SUM(importe) FROM conceptos) resultado,
            COALESCE((SELECT json_agg(cobros_por_mes_servicio ORDER BY desde, hasta)
                FROM cobros_por_mes_servicio),'[]') cobros_por_mes_servicio,
            COALESCE((SELECT json_agg(facturas_cobros_mes ORDER BY fecha_emision,id_factura)
                FROM facturas_cobros_mes),'[]') facturas_cobros_mes,
            COALESCE((SELECT json_agg(pagos_por_mes_anterior ORDER BY mes)
                FROM pagos_por_mes_anterior),'[]') pagos_por_mes_anterior,
            '[]'::json otros_pagos, (SELECT row_to_json(conciliacion) FROM conciliacion) consumo_mechita,
            -- Los gastos directos salen de caja mediante el pago a su proveedor.
            c.pagos_proveedores+prestamos_mes.salidas desembolsos,
            prestamos_mes.entradas entradas_prestamos, prestamos_mes.salidas salidas_prestamos,
            c.cobros-c.pagos_proveedores+prestamos_mes.entradas-prestamos_mes.salidas flujo_registrado,
            (SELECT json_agg(json_build_object('concepto',concepto,'importe',importe::text) ORDER BY orden,concepto) FROM conceptos) conceptos,
            to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI:SS') generado_en,
            ((CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date-1)::text remuneraciones_hasta
        FROM ingresos i CROSS JOIN prestamos_mes CROSS JOIN caja c CROSS JOIN cobertura CROSS JOIN sueldos_periodo
    `, [fecha_desde, fecha_hasta]);
    return { fecha_desde, fecha_hasta, ...result.rows[0] };
};

const mesServicioFactura = "COALESCE(p.mes_servicio,fuente.mes_servicio,date_trunc('month',f.fecha_emision)::date)";
const distribuirImporte = importe => `
    SUM(round(${importe}*acumulado/NULLIF(f.valor_neto,0),2)
        - round(${importe}*(acumulado-importe_renglon)/NULLIF(f.valor_neto,0),2))`;

const cuentasPorCobrar = async (client = pool, { fecha_desde = null, fecha_hasta = null } = {}) => {
    const { rows: [catalogo] } = await client.query(
        "SELECT to_regclass('saldo_favor_cliente_historico') IS NOT NULL disponible");
    const saldoAFavor = catalogo.disponible ? `(SELECT COALESCE(SUM(s.monto),0)
        FROM saldo_favor_cliente_historico s JOIN pago pc USING(id_pago)
        WHERE pc.id_factura=f.id_factura AND pc.estado='REGISTRADO')` : '0::numeric';
    const result = await client.query(`
        WITH facturas_periodo AS (
            SELECT f.id_factura, f.numero_factura, f.fecha_emision::text, f.fecha_vencimiento::text,
                e.id_empresa, e.nombre empresa, f.historico,f.importe_pagado_previo,f.archivo_origen,f.hoja_origen,f.fila_origen,
                COALESCE(r.desde,(to_jsonb(fuente)->>'ajuste_transporte_desde')::date,${mesServicioFactura})::text mes_servicio_desde,
                COALESCE(r.hasta,${mesServicioFactura})::text mes_servicio_hasta,
                COALESCE(r.valor_neto,f.valor_neto) valor_neto,
                COALESCE(r.valor_neto+r.retencion,f.subtotal) valor_factura,
                COALESCE(r.retencion,f.retencion) retencion,
                COALESCE(r.ajuste,f.importe_ajuste_cierre) ajuste,
                pagos.fecha_ultimo_cobro::text,
                COALESCE((SELECT json_agg(json_build_object('fecha',p2.fecha_pago::text,'importe',p2.monto::text,
                    'comprobante',p2.numero_comprobante,'estado',p2.estado) ORDER BY p2.fecha_pago)
                    FROM pago p2 WHERE p2.id_factura=f.id_factura),'[]') cobros,
                COALESCE((SELECT json_agg(json_build_object('id_liquidacion',l.id_liquidacion,'gasolinera',g.nombre,
                    'desde',l.periodo_inicio::text,'hasta',l.periodo_fin::text,'total',l.total_liquidacion::text,
                    'conciliacion_historica',fl.conciliacion_historica,'cliente_documento',fl.cliente_documento,
                    'id_grupo',fl.id_grupo,'diferencia_neta',fl.diferencia_neta) ORDER BY g.nombre,l.id_liquidacion)
                    FROM factura_liquidacion_consulta fl JOIN liquidacion l USING(id_liquidacion) JOIN gasolinera g USING(id_gasolinera)
                    WHERE fl.id_factura=f.id_factura AND fl.vigente),'[]') liquidaciones,
                COALESCE(r.cobrado,base.cobrado) cobrado,
                COALESCE(r.valor_neto,f.valor_neto)-COALESCE(r.cobrado,base.cobrado)
                    -COALESCE(r.ajuste,f.importe_ajuste_cierre) saldo,
                COALESCE(r.favor,base.favor) saldo_favor,
                COALESCE(f.fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,false)
                    AND f.valor_neto>f.importe_ajuste_cierre+base.cobrado vencida
            FROM factura f JOIN empresa e USING(id_empresa)
            LEFT JOIN factura_periodo_fuente fuente USING(id_factura)
            LEFT JOIN LATERAL (
                SELECT MIN(date_trunc('month',l.periodo_inicio)::date) mes_servicio
                FROM factura_liquidacion_consulta fl JOIN liquidacion l USING(id_liquidacion)
                WHERE fl.id_factura=f.id_factura AND fl.vigente
            ) p ON true
            LEFT JOIN LATERAL (
                SELECT SUM(monto) cobrado, MAX(fecha_pago) fecha_ultimo_cobro
                FROM pago WHERE id_factura=f.id_factura AND estado='REGISTRADO'
            ) pagos ON true
            CROSS JOIN LATERAL (
                SELECT f.importe_pagado_previo+COALESCE(pagos.cobrado,0) cobrado, ${saldoAFavor} favor
            ) base
            LEFT JOIN LATERAL (
                SELECT MIN(desde) desde, MAX(hasta) hasta, SUM(importe_renglon) valor_neto, SUM(retencion) retencion,
                    ${distribuirImporte('base.cobrado')} cobrado,
                    ${distribuirImporte('f.importe_ajuste_cierre')} ajuste,
                    ${distribuirImporte('base.favor')} favor
                FROM (
                    SELECT (x->>'mes_desde')::date desde, (x->>'mes_hasta')::date hasta, (x->>'importe')::numeric importe_renglon,
                        COALESCE(l.retencion,0) retencion,
                        SUM((x->>'importe')::numeric) OVER (ORDER BY (x->>'mes_hasta')::date, n) acumulado
                    FROM jsonb_array_elements(NULLIF(to_jsonb(f)->'renglones','null'::jsonb)) WITH ORDINALITY a(x,n)
                    LEFT JOIN liquidacion l ON l.id_liquidacion=(x->>'id_liquidacion')::int
                ) lineas
                WHERE $1::date IS NULL OR hasta BETWEEN $1::date AND $2::date
            ) r ON true
            WHERE f.estado='REGISTRADA' AND ($1::date IS NULL OR
                CASE WHEN jsonb_typeof(to_jsonb(f)->'renglones')='array' THEN r.hasta IS NOT NULL
                    ELSE ${mesServicioFactura} BETWEEN $1::date AND $2::date END)
        ), clientes AS (
            SELECT id_empresa, empresa, COUNT(*)::int cantidad_facturas,
                SUM(valor_neto)::text neto_facturas, SUM(cobrado)::text cobrado,
                SUM(saldo)::text saldo, COALESCE(SUM(saldo) FILTER(WHERE vencida),0)::text vencido,
                json_agg(json_build_object('id_factura',id_factura,'numero_factura',numero_factura,
                    'fecha_emision',fecha_emision,'fecha_vencimiento',fecha_vencimiento,'valor_neto',valor_neto::text,
                    'fecha_ultimo_cobro',fecha_ultimo_cobro,'valor_factura',valor_factura::text,
                    'retencion',retencion::text,'ajuste',ajuste::text,
                    'mes_servicio_desde',mes_servicio_desde,'mes_servicio_hasta',mes_servicio_hasta,
                    'historico',historico,'importe_pagado_previo',importe_pagado_previo::text,'archivo_origen',archivo_origen,'hoja_origen',hoja_origen,'fila_origen',fila_origen,'cobros',cobros,'liquidaciones',liquidaciones,'cobrado',cobrado::text,'saldo',saldo::text,'vencida',vencida) ORDER BY fecha_emision,id_factura) facturas
            FROM facturas_periodo GROUP BY id_empresa,empresa
        ), saldos_favor AS (
            SELECT id_empresa, empresa, SUM(saldo_favor)::text importe
            FROM facturas_periodo WHERE saldo_favor>0 GROUP BY id_empresa,empresa
        ) SELECT COALESCE((SELECT SUM(saldo) FROM facturas_periodo),0) total_pendiente,
            COALESCE((SELECT SUM(cobrado) FROM facturas_periodo),0) total_abonado,
            COALESCE((SELECT SUM(valor_neto) FROM facturas_periodo),0) total_neto,
            COALESCE((SELECT SUM(saldo) FROM facturas_periodo WHERE vencida),0) total_vencido,
            (SELECT COUNT(*)::int FROM facturas_periodo WHERE saldo>0) cantidad_facturas,
            (SELECT COUNT(*)::int FROM facturas_periodo) cantidad_facturas_periodo,
            (SELECT COUNT(*)::int FROM clientes WHERE saldo::numeric>0) cantidad_clientes,
            COALESCE((SELECT json_agg(clientes ORDER BY saldo::numeric DESC,empresa) FROM clientes),'[]') clientes,
            COALESCE((SELECT json_agg(saldos_favor ORDER BY empresa) FROM saldos_favor),'[]') saldos_a_favor,
            to_char(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI:SS') generado_en
    `, [fecha_desde, fecha_hasta]);
    return result.rows[0] ?? null;
};

async function saldosAlCierre({ fecha_desde, fecha_hasta }, client = pool) {
    const { rows: [saldos] } = await client.query(`
        WITH corte_vencidos AS (
            SELECT LEAST($2::date, (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date) fecha
        ), corte_proveedores AS (
            SELECT (date_trunc('month', $2::date) + interval '2 months' - interval '1 day')::date fecha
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
                NULL::text tipo_prestamo_mechita, NULL::int id_factura_proveedor, NULL::text numero_factura,
                NULL::date fecha_emision, NULL::date fecha_vencimiento, NULL::text concepto,
                NULL::date ultimo_pago, 0::numeric operativo,
                $2::date fecha_corte_pagos,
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
                f.id_proveedor, pr.nombre, CASE WHEN cm.periodo IS NOT NULL THEN 'CONSUMO_MENSUAL' ELSE m.tipo_prestamo_mechita END, f.id_factura_proveedor, f.numero_factura,
                f.fecha_emision, f.fecha_vencimiento,
                COALESCE(d.concepto, CASE m.tipo_prestamo_mechita
                    WHEN 'SUELDOS' THEN 'Sueldos de ' || to_char(m.mes_sueldos,'MM/YYYY')
                    WHEN 'OTROS' THEN 'Préstamo' END),
                p.ultimo_pago,
                LEAST(f.total,COALESCE(r.importe,0)), corte.fecha,
                CASE WHEN (f.fecha_ajuste_cierre AT TIME ZONE 'America/Guayaquil')::date <= corte.fecha
                     THEN f.importe_ajuste_cierre ELSE 0 END
            FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
            LEFT JOIN prestamo_mechita m USING(id_factura_proveedor)
            CROSS JOIN corte_proveedores corte
            LEFT JOIN consumo_mechita cm USING(id_factura_proveedor)
            ${costosFacturaMechita}
            LEFT JOIN LATERAL (
                SELECT SUM(monto) importe, MAX(fecha_pago) ultimo_pago FROM pago_proveedor
                WHERE id_factura_proveedor=f.id_factura_proveedor AND fecha_pago <= corte.fecha
                    AND (estado='REGISTRADO' OR fecha_anulacion >= corte.fecha+1)
            ) p ON true
            LEFT JOIN LATERAL (
                SELECT string_agg(DISTINCT descripcion, ' · ' ORDER BY descripcion) concepto
                FROM detalle_factura_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor
            ) d ON true
            WHERE CASE WHEN cm.periodo IS NOT NULL THEN cm.periodo WHEN m.tipo_prestamo_mechita='SUELDOS' THEN COALESCE(m.mes_sueldos,f.fecha_emision)
                       ELSE f.fecha_emision END BETWEEN $1::date AND $2::date
                AND (f.estado='REGISTRADA' OR f.fecha_anulacion >= corte.fecha+1)
        ), limites_brutos AS (
            SELECT documentos.*,
                LEAST(total,abonos+previo) pagado_max,
                LEAST(total,abonos+CASE WHEN fecha_corte <= fecha_corte_pagos+1 THEN previo ELSE 0 END) pagado_min
            FROM documentos
        ), limites AS (
            -- Los abonos y ajustes de facturas mixtas se prorratean sobre el saldo no operativo.
            SELECT tipo, id_proveedor, proveedor, tipo_prestamo_mechita, id_factura_proveedor, numero_factura,
                fecha_emision, fecha_vencimiento, concepto, ultimo_pago, operativo, total valor_factura,
                total-operativo total, round(pagado_min*restante.fraccion,2) pagado_min,
                round(pagado_max*restante.fraccion,2) pagado_max,
                round((pagado_max+ajuste)*restante.fraccion,2)-round(pagado_max*restante.fraccion,2) ajuste
            FROM limites_brutos
            CROSS JOIN LATERAL (SELECT COALESCE((total-operativo)/NULLIF(total,0),1) fraccion) restante
        ), desglose_proveedores AS (
            SELECT id_factura_proveedor, id_proveedor, tipo_prestamo_mechita, numero_factura,
                ${nombreProveedorResumen} proveedor,
                fecha_emision::text, fecha_vencimiento::text, concepto, ultimo_pago::text,
                valor_factura, operativo, total, pagado_min pagado, ajuste,
                total-pagado_max-ajuste pendiente, pagado_max-pagado_min incierto
            FROM limites WHERE tipo='proveedor' AND (operativo=0 OR total>0)
        ) SELECT
            (SELECT COALESCE(SUM(saldo_min),0) FROM vencidos) vencido_al_corte,
            (SELECT COALESCE(SUM(saldo_max-saldo_min),0) FROM vencidos) vencido_incierto,
            COALESCE(SUM(total-pagado_max-ajuste) FILTER (WHERE tipo='cliente'),0) cobros_pendientes,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='cliente'),0) cobros_inciertos,
            COALESCE(SUM(total) FILTER (WHERE tipo='proveedor'),0) proveedores_total_cierre,
            COALESCE(SUM(pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_pagado_cierre,
            COALESCE(SUM(total-pagado_max-ajuste) FILTER (WHERE tipo='proveedor'),0) proveedores_pendiente_cierre,
            COALESCE(SUM(pagado_max-pagado_min) FILTER (WHERE tipo='proveedor'),0) proveedores_inciertos,
            COALESCE((SELECT json_agg(d ORDER BY d.proveedor, d.fecha_emision, d.id_factura_proveedor)
                FROM desglose_proveedores d),'[]') proveedores_al_cierre
        FROM limites
    `, [fecha_desde, fecha_hasta]);
    return saldos;
}

async function pagosProveedoresDelMes({ fecha_desde, fecha_hasta }, client = pool) {
    const { rows } = await client.query(`
        WITH ${movimientosProveedor}
        SELECT * FROM desglose WHERE pagado>0 ORDER BY fecha_pago,id_pago_proveedor
    `, [fecha_desde, fecha_hasta]);
    return rows;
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
                COALESCE(r.mes,${mesServicioFactura}) mes_servicio,
                COALESCE(r.mes,${mesServicioFactura}) BETWEEN $1::date AND $2::date principal,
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
                COUNT(DISTINCT v.id_viaje)::int viajes, ARRAY_AGG(DISTINCT v.id_viaje) ids_viajes, SUM(d.galones) galones
            FROM viaje v JOIN detalle_viaje d USING(id_viaje)
            LEFT JOIN factura_por_entrega fe USING(id_detalle_viaje)
            WHERE v.estado='REGISTRADO' AND v.fecha_inicio >= $1::date AND v.fecha_inicio < $2::date+1
            GROUP BY 1,2
        ), desglose AS (
            SELECT f.id_factura, COALESCE(ef.id_empresa, f.id_empresa) id_empresa, ef.orden_estacion,
                COALESCE(ef.gasolinera,f.gasolinera_documento) gasolinera, vm.viajes, vm.ids_viajes, vm.galones, f.numero_factura, f.fecha_emision, f.fecha_ultimo_cobro, f.vinculada,
                f.id_grupo, f.diferencia_neta, f.mes_servicio, f.principal,
                f.total_cobrable, f.total_cobrado,
                f.total_cobrable-f.cobrado_max-f.ajuste pendiente,
                f.cobrado_max-f.total_cobrado incierto, f.servicio_sin_viajes, f.ajuste_transporte_desde,
                f.subtotal_factura, f.retencion
            FROM facturas f
            LEFT JOIN estaciones_facturadas ef USING(id_factura)
            LEFT JOIN viajes_mes vm USING(id_factura)
            UNION ALL
            SELECT NULL, g.id_empresa, g.id_gasolinera, g.nombre, vm.viajes, vm.ids_viajes, vm.galones, NULL, NULL, NULL, false, NULL, NULL,
                NULL, false, NULL, NULL, NULL, NULL, false, NULL, NULL, NULL
            FROM viajes_mes vm JOIN gasolinera g USING(id_gasolinera)
            WHERE vm.id_factura IS NULL
        )
        SELECT d.id_factura, d.id_empresa, d.gasolinera, d.viajes, d.ids_viajes, d.galones, d.numero_factura, d.fecha_emision, d.vinculada, d.id_grupo, d.diferencia_neta,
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

module.exports = { costosMensuales, conciliacionConsumo, consumoMensual, mensual, cuentasPorCobrar, saldosAlCierre, facturacionAlCierre, pagosProveedoresDelMes };
