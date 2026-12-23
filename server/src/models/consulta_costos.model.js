const pool = require('../config/database');
const { combustible } = require('./costos_operativos.model');
const { costosMensuales, conciliacionConsumo } = require('./resumen.model');

// Fecha operativa para estimaciones, fecha de reconocimiento para comprobantes históricos.
async function consultar(f, client = pool) {
    const args = [f.desde, f.hasta, f.id_vehiculo, f.id_chofer];
    const { rows } = await client.query(`
        WITH reales AS (
            SELECT tipo,id_viaje,id_viatico_chofer,sum(monto) monto
            FROM costo_real_operativo WHERE tipo IN ('PEAJE','VIATICO') AND fecha BETWEEN $1 AND $2
            GROUP BY tipo,id_viaje,id_viatico_chofer
        ), costos AS (
            SELECT 'PEAJE' concepto,v.id_viaje id,v.id_vehiculo,v.id_chofer,v.fecha_inicio fecha,
                CASE WHEN v.fecha_inicio BETWEEN $1 AND $2 THEN c.valor END estimado,
                COALESCE(r.monto,CASE WHEN c.valor=0 OR cr.id_resolucion IS NOT NULL THEN 0 END) importe_real
            FROM viaje v LEFT JOIN costo_viaje c ON c.id_viaje=v.id_viaje AND c.tipo_costo='PEAJE'
            LEFT JOIN costo_resolucion cr ON cr.id_viaje=v.id_viaje AND cr.estado='VIGENTE'
            LEFT JOIN reales r ON r.id_viaje=v.id_viaje AND r.tipo='PEAJE'
            WHERE r.monto IS NOT NULL OR (v.fecha_inicio BETWEEN $1 AND $2 AND c.id_costo IS NOT NULL
                AND (v.estado='REGISTRADO' OR v.conservar_costos))
            UNION ALL
            SELECT 'VIATICO',vc.id_viatico_chofer,NULL,vc.id_chofer,vc.fecha,
                CASE WHEN vc.fecha BETWEEN $1 AND $2 THEN vc.total END,
                COALESCE(r.monto,CASE WHEN cr.id_resolucion IS NOT NULL THEN 0 END)
            FROM viatico_chofer vc LEFT JOIN costo_resolucion cr ON cr.id_viatico_chofer=vc.id_viatico_chofer AND cr.estado='VIGENTE'
            LEFT JOIN reales r ON r.id_viatico_chofer=vc.id_viatico_chofer AND r.tipo='VIATICO'
            WHERE r.monto IS NOT NULL OR (vc.fecha BETWEEN $1 AND $2 AND (cr.id_resolucion IS NOT NULL OR EXISTS(
                SELECT FROM viaje v WHERE v.id_chofer=vc.id_chofer AND v.fecha_inicio=vc.fecha AND (v.estado='REGISTRADO' OR v.conservar_costos))))
            UNION ALL
            SELECT CASE WHEN clase='CORRECTIVO' THEN 'REPARACION' ELSE 'MANTENIMIENTO' END,
                id_mantenimiento,id_vehiculo,NULL,fecha_inicio::date,NULL,monto FROM mantenimiento
            WHERE estado='REGISTRADO' AND fecha_inicio >= $1 AND fecha_inicio < $2::date+1
            UNION ALL
            SELECT 'ADICIONAL',g.id_gasto,g.id_vehiculo,NULL,g.fecha,NULL,g.monto FROM gasto g
            WHERE g.estado='REGISTRADO' AND g.fecha BETWEEN $1 AND $2
              AND NOT EXISTS(SELECT FROM gasto_documento_origen d WHERE d.id_gasto=g.id_gasto AND d.pago_directo)
              AND NOT EXISTS(SELECT FROM conciliacion_mechita_origen o WHERE o.id_gasto=g.id_gasto)
            UNION ALL
            SELECT 'ANTICIPO',h.id_movimiento_financiero_historico,NULL,ch.id_chofer,h.fecha,NULL,h.monto
            FROM movimiento_financiero_historico h LEFT JOIN LATERAL (
                SELECT min(id_chofer) id_chofer FROM chofer
                WHERE upper(trim(nombre))=upper(trim(h.beneficiario)) HAVING count(*)=1
            ) ch ON true
            WHERE h.concepto='ANTICIPO_SUELDO' AND h.numero_cheque IS NULL AND h.fecha BETWEEN $1 AND $2
            UNION ALL
            SELECT 'EXTRA',id_remuneracion_chofer,NULL,id_chofer,fecha,NULL,importe_adicional
            FROM remuneracion_chofer WHERE fecha BETWEEN $1 AND $2 AND importe_adicional<>0
            UNION ALL
            SELECT 'REMUNERACION',id_remuneracion_chofer,NULL,id_chofer,fecha,importe_base,NULL
            FROM remuneracion_chofer WHERE fecha BETWEEN $1 AND $2 AND (trabajo_realizado OR importe_base<>0)
        )
        SELECT c.*,c.concepto||':'||c.id clave,ch.nombre chofer,v.placa,
            CASE WHEN c.importe_real IS NULL AND c.concepto IN ('VIATICO','PEAJE') THEN 'PENDIENTE_RESOLVER' END situacion,
            r.trabajo_realizado, r.importe_adicional,
            (SELECT count(*)::int FROM viaje j WHERE j.id_chofer=c.id_chofer AND j.fecha_inicio=c.fecha
                AND j.estado='REGISTRADO' AND ($3::int IS NULL OR j.id_vehiculo=$3)) viajes_dia
        FROM costos c LEFT JOIN chofer ch USING(id_chofer) LEFT JOIN vehiculo v USING(id_vehiculo)
        LEFT JOIN remuneracion_chofer r ON c.concepto='REMUNERACION' AND r.id_remuneracion_chofer=c.id
        WHERE ($4::int IS NULL OR c.id_chofer=$4) AND ($3::int IS NULL OR c.id_vehiculo=$3 OR
            (c.id_vehiculo IS NULL AND EXISTS(SELECT FROM viaje j WHERE j.id_chofer=c.id_chofer
              AND j.fecha_inicio=c.fecha AND j.id_vehiculo=$3 AND j.estado='REGISTRADO')))
    `,args);
    if (!f.concepto || f.concepto==='COMBUSTIBLE') {
        for (const x of await combustible(f,client)) rows.push({
            ...x, clave:'COMBUSTIBLE:'+x.id_vehiculo, concepto:'COMBUSTIBLE',
            estimado:x.pendientes_estimacion ? null : x.estimado, importe_real:f.id_chofer ? null : x.adquirido
        });
    }
    const result = rows.filter(r => !f.concepto || r.concepto===f.concepto);
    if (f.id_vehiculo || f.id_chofer || (f.concepto && f.concepto!=='REMUNERACION')) return result;
    const {rows: meses} = await client.query(`
        SELECT to_char(m,'YYYY-MM') mes,m::date::text fecha_desde,(m+interval '1 month - 1 day')::date::text fecha_hasta
        FROM generate_series(date_trunc('month',$1::date::timestamp),$2::date::timestamp,interval '1 month') m
        WHERE m >= $1::date AND m+interval '1 month - 1 day' <= $2::date
        AND m <= current_date
    `,args.slice(0,2));
    for (const mes of meses) {
        const {rows:[info]} = await client.query(`WITH ${costosMensuales}, ${conciliacionConsumo} SELECT c.*,
        (SELECT COALESCE(json_agg(x), '[]') FROM financiados x) financiados,
        (SELECT COALESCE(sum(importe_base),0) FROM remuneracion_chofer WHERE fecha BETWEEN $1 AND $2) generado,
        (SELECT COALESCE(json_agg(s ORDER BY s.numero_factura),'[]') FROM (
            SELECT f.numero_factura,f.total,pr.nombre proveedor,
                f.importe_pagado_previo+COALESCE(sum(p.monto),0) pagado,
                string_agg(concat_ws(' · ',p.numero_cheque,p.fecha_pago::text),', ' ORDER BY p.fecha_pago)
                    FILTER(WHERE p.id_pago_proveedor IS NOT NULL) pagos
            FROM factura_proveedor f JOIN proveedor pr USING(id_proveedor)
            LEFT JOIN prestamo_mechita m USING(id_factura_proveedor)
            LEFT JOIN categoria_compra k USING(id_categoria_compra)
            LEFT JOIN pago_proveedor p ON p.id_factura_proveedor=f.id_factura_proveedor AND p.estado='REGISTRADO'
            WHERE f.estado='REGISTRADA' AND COALESCE(f.periodo_sueldos,m.mes_sueldos)=$1::date
                AND (k.codigo='SUELDOS' OR m.tipo_prestamo_mechita='SUELDOS')
            GROUP BY f.id_factura_proveedor,pr.nombre
        ) s) sueldos
         FROM conciliacion c`,[mes.fecha_desde,mes.fecha_hasta]);
        result.push({...info,mes:mes.mes,clave:'MES:'+mes.mes,concepto:'MES'});
    }
    return result;
}
module.exports = { consultar };
