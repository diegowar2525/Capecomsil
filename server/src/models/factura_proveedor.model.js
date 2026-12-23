const pool = require("../config/database");

// Fragmentos constantes compartidos: nunca contienen valores recibidos por HTTP.

// Fragmentos constantes compartidos: nunca contienen valores recibidos por HTTP.
const resumenPagos = `LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(monto),0) AS total_pagado FROM pago_proveedor
    WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO'
) pagos ON true`;

const resumenRendicion = `LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(importe_real),0) aplicado
    FROM costo_resolucion r WHERE r.id_factura_proveedor=f.id_factura_proveedor AND r.estado='VIGENTE'
) rendicion ON true`;

const facturasParaRendicion = async (id = null, client = pool) => (await client.query(`
    SELECT f.id_factura_proveedor,f.numero_factura,f.fecha_emision::text,p.nombre AS proveedor,
        f.total::text, rendicion.aplicado::text AS aplicado,
        (f.total-rendicion.aplicado)::text AS saldo_por_rendir
    FROM factura_proveedor f JOIN proveedor p USING (id_proveedor)
    ${resumenRendicion}
    WHERE ($1::int IS NULL OR f.id_factura_proveedor=$1) AND f.estado='REGISTRADA'
        AND upper(btrim(p.nombre)) <> 'MECHITA'
        AND NOT EXISTS (SELECT FROM pago_proveedor pago JOIN conciliacion_mechita_origen origen USING(id_pago_proveedor)
            WHERE pago.id_factura_proveedor=f.id_factura_proveedor AND pago.estado='REGISTRADO')
        AND f.importe_ajuste_cierre=0 AND f.total>rendicion.aplicado
        AND NOT EXISTS (SELECT 1 FROM detalle_factura_proveedor d
            WHERE d.id_factura_proveedor=f.id_factura_proveedor AND d.tipo_concepto='PRODUCTO')
        AND NOT EXISTS (SELECT 1 FROM mantenimiento m WHERE m.id_factura_proveedor=f.id_factura_proveedor AND m.estado='REGISTRADO')
        AND NOT EXISTS (SELECT 1 FROM abastecimiento_factura a WHERE a.id_factura_proveedor=f.id_factura_proveedor)
        AND NOT EXISTS (SELECT 1 FROM gasto_documento_origen d WHERE d.id_factura_proveedor=f.id_factura_proveedor)
        AND NOT EXISTS (SELECT 1 FROM consumo_mechita cm WHERE cm.id_factura_proveedor=f.id_factura_proveedor)
        AND NOT EXISTS (SELECT 1 FROM prestamo_mechita m WHERE m.id_factura_proveedor=f.id_factura_proveedor)
    ORDER BY f.fecha_emision DESC,f.id_factura_proveedor DESC`, [id])).rows;

const camposPago = `(f.importe_pagado_previo+pagos.total_pagado)::text AS total_pagado,
    (f.total-f.importe_pagado_previo-pagos.total_pagado-f.importe_ajuste_cierre)::text AS saldo_pendiente,
    CASE WHEN f.importe_ajuste_cierre > 0 THEN 'LIQUIDADA_POR_AJUSTE'
         WHEN f.total=(f.importe_pagado_previo+pagos.total_pagado) THEN 'PAGADA'
         WHEN (f.importe_pagado_previo+pagos.total_pagado)>0 THEN 'PARCIAL' ELSE 'PENDIENTE' END AS estado_pago,
    (f.estado <> 'ANULADA' AND f.total>(f.importe_pagado_previo+pagos.total_pagado+f.importe_ajuste_cierre)
     AND COALESCE(f.fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,false)) AS vencida`;

const resumenRecepcion = `LEFT JOIN LATERAL (
    SELECT CASE
        WHEN f.estado='ANULADA' OR count(*)=0 THEN 'NO_APLICA'
        WHEN bool_and(COALESCE(r.recibido,0)>=d.cantidad) THEN 'COMPLETA'
        WHEN bool_or(r.recibido>0) THEN 'PARCIAL'
        ELSE 'PENDIENTE' END AS estado_recepcion
    FROM detalle_factura_proveedor d
    LEFT JOIN LATERAL (
        SELECT sum(dr.cantidad_recibida) AS recibido
        FROM detalle_recepcion_compra dr JOIN recepcion_compra rc USING(id_recepcion_compra)
        WHERE dr.id_detalle_factura_proveedor=d.id_detalle_factura_proveedor AND rc.estado='REGISTRADA'
    ) r ON true
    WHERE d.id_factura_proveedor=f.id_factura_proveedor AND d.tipo_concepto='PRODUCTO'
) recepcion ON true`;

const datosCompra = `to_char(cm.periodo,'YYYY-MM') periodo_consumo, COALESCE(f.descripcion_compra,h.texto) descripcion_compra,
            COALESCE(f.periodo_sueldos,m.mes_sueldos)::text periodo_sueldos,
            COALESCE(CASE WHEN cm.periodo IS NOT NULL THEN 'Consumo mensual' END,
                (SELECT nombre FROM categoria_compra WHERE id_categoria_compra=f.id_categoria_compra),
                (SELECT nombre FROM categoria_compra WHERE codigo=m.tipo_prestamo_mechita),
                CASE WHEN EXISTS(SELECT FROM mantenimiento t WHERE t.id_factura_proveedor=f.id_factura_proveedor)
                    THEN 'Mantenimiento' END) categoria,
            m.tipo_prestamo_mechita, m.mes_sueldos::text, m.respaldo_prestamo`;

const findAll = async (client = pool, rango = [null, null]) => {
    const result = await client.query(
        `SELECT f.*, ${datosCompra},
            pr.nombre AS nombre_proveedor, ${camposPago}, recepcion.estado_recepcion
        FROM factura_proveedor f JOIN proveedor pr ON pr.id_proveedor=f.id_proveedor
        LEFT JOIN consumo_mechita cm ON cm.id_factura_proveedor=f.id_factura_proveedor
        LEFT JOIN descripcion_factura_historica h ON h.id_factura_proveedor=f.id_factura_proveedor
        LEFT JOIN prestamo_mechita m ON m.id_factura_proveedor=f.id_factura_proveedor
        ${resumenPagos} ${resumenRecepcion}
        WHERE ($1::date IS NULL OR f.fecha_emision >= $1)
          AND ($2::date IS NULL OR f.fecha_emision <= $2)
        ORDER BY f.id_factura_proveedor DESC`, rango
    );

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT f.*, ${datosCompra},
            pr.nombre AS nombre_proveedor, ${camposPago}, rendicion.aplicado::text AS aplicado_costos,
            (f.total-rendicion.aplicado)::text AS saldo_por_rendir, COALESCE((
            SELECT jsonb_agg(to_jsonb(d) || jsonb_build_object(
                'cantidad', d.cantidad::text, 'precio_unitario', d.precio_unitario::text,
                'descuento', d.descuento::text, 'subtotal', d.subtotal::text,
                'porcentaje_impuesto', d.porcentaje_impuesto::text,
                'importe_final_sin_desglose', f.importe_final_sin_desglose,
                'impuesto', d.impuesto::text, 'total_linea', d.total_linea::text)
                ORDER BY d.id_detalle_factura_proveedor)
            FROM detalle_factura_proveedor d WHERE d.id_factura_proveedor = f.id_factura_proveedor
        ), '[]'::jsonb) AS detalles
        FROM factura_proveedor f JOIN proveedor pr ON pr.id_proveedor=f.id_proveedor
        LEFT JOIN consumo_mechita cm ON cm.id_factura_proveedor=f.id_factura_proveedor
        LEFT JOIN descripcion_factura_historica h ON h.id_factura_proveedor=f.id_factura_proveedor
        LEFT JOIN prestamo_mechita m ON m.id_factura_proveedor=f.id_factura_proveedor
        ${resumenPagos} ${resumenRendicion} WHERE f.id_factura_proveedor = $1
    `,
        [id]
    );

    const factura = result.rows[0] ?? null;
    if (factura) factura.costos = (await client.query(`
        SELECT r.id_resolucion,CASE WHEN r.id_viaje IS NOT NULL THEN 'PEAJE' ELSE 'VIATICO' END concepto,
            r.id_viaje,vc.fecha::text fecha_viatico,c.nombre chofer,r.estimado,r.importe_real,r.estado
        FROM costo_resolucion r LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
        LEFT JOIN chofer c ON c.id_chofer=vc.id_chofer WHERE r.id_factura_proveedor=$1 ORDER BY r.id_resolucion`,[id])).rows;
    return factura;
};

const create = async (client, data) => {
    const result = await client.query(
        `
        INSERT INTO
            factura_proveedor (
                id_proveedor,
                numero_factura,
                fecha_emision,
                fecha_vencimiento, id_categoria_compra, descripcion_compra, periodo_sueldos,
                subtotal,
                descuento_total,
                impuestos,
                total
            )
        VALUES
            ($1, $2, $3, $4, $5, $6, $7, 0, 0, 0, 0)
        RETURNING
            *
    `,
        [data.id_proveedor, data.numero_factura, data.fecha_emision, data.fecha_vencimiento,
            data.id_categoria_compra, data.descripcion_compra, data.periodo_sueldos]
    );

    return result.rows[0] ?? null;
};

const updateTotales = async (client, id) => {
    const result = await client.query(
        `
        UPDATE factura_proveedor
        SET
            subtotal = t.subtotal,
            descuento_total = t.descuento,
            impuestos = t.impuestos,
            total = t.subtotal + t.impuestos
        FROM
            (
                SELECT
                    SUM(subtotal) AS subtotal,
                    SUM(descuento) AS descuento,
                    SUM(impuesto) AS impuestos
                FROM
                    detalle_factura_proveedor
                WHERE
                    id_factura_proveedor = $1
            ) t
        WHERE
            id_factura_proveedor = $1
        RETURNING
            factura_proveedor.*
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findByIdForUpdate = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            factura_proveedor
        WHERE
            id_factura_proveedor = $1
        FOR UPDATE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findCuentasPorPagar = async (id, client = pool) => {
    const result = await client.query(
        `SELECT f.*, pr.nombre AS nombre_proveedor, ${camposPago}
        FROM factura_proveedor f JOIN proveedor pr ON pr.id_proveedor=f.id_proveedor ${resumenPagos}
        WHERE f.id_proveedor=$1 AND f.estado <> 'ANULADA' AND f.total>(f.importe_pagado_previo+pagos.total_pagado+f.importe_ajuste_cierre)
        ORDER BY f.fecha_vencimiento NULLS LAST, f.id_factura_proveedor`,
        [id]
    );

    return result.rows;
};

const getDependenciasVigentes = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            EXISTS (
                SELECT
                    1
                FROM
                    pago_proveedor
                WHERE
                    id_factura_proveedor = $1
                    AND estado = 'REGISTRADO'
            ) AS tiene_pagos,
            EXISTS (
                SELECT
                    1
                FROM
                    recepcion_compra
                WHERE
                    id_factura_proveedor = $1
                    AND estado = 'REGISTRADA'
            ) AS tiene_recepciones
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const anular = async (client, id, motivo) => {
    const result = await client.query(
        `
        UPDATE factura_proveedor
        SET
            estado = 'ANULADA',
            fecha_anulacion = CURRENT_TIMESTAMP,
            motivo_anulacion = $2
        WHERE
            id_factura_proveedor = $1
        RETURNING
            *
    `,
        [id, motivo]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    getDependenciasVigentes,
    anular,
    findCuentasPorPagar,
    findByIdForUpdate,
    findAll,
    facturasParaRendicion,
    findById,
    create,
    updateTotales
};
