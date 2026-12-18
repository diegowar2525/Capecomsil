const pool = require("../config/database");

const create = async (client, data) => {
    const result = await client.query(
        `
        INSERT INTO
            recepcion_compra (id_factura_proveedor, fecha_recepcion, numero_comprobante, observacion)
        VALUES
            ($1, $2, $3, $4)
        RETURNING
            *
    `,
        [data.id_factura_proveedor, data.fecha_recepcion, data.numero_comprobante, data.observacion]
    );

    return result.rows[0] ?? null;
};

const findByFactura = async (id = null, client = pool, recepcionId = null) => {
    const result = await client.query(
        `
        SELECT
            r.*, f.numero_factura, pr.nombre AS nombre_proveedor,
            COALESCE(
                (
                    SELECT
                        jsonb_agg(
                            to_jsonb(d) || jsonb_build_object('cantidad_recibida', d.cantidad_recibida::text, 'descripcion', df.descripcion)
                            ORDER BY
                                d.id_detalle_recepcion_compra
                        )
                    FROM
                        detalle_recepcion_compra d JOIN detalle_factura_proveedor df USING(id_detalle_factura_proveedor)
                    WHERE
                        d.id_recepcion_compra = r.id_recepcion_compra
                ),
                '[]'::jsonb
            ) AS detalles
        FROM
            recepcion_compra r JOIN factura_proveedor f USING(id_factura_proveedor)
            JOIN proveedor pr ON pr.id_proveedor = f.id_proveedor
        WHERE
            ($1::integer IS NULL OR r.id_factura_proveedor = $1)
            AND ($2::integer IS NULL OR r.id_recepcion_compra = $2)
        ORDER BY
            r.fecha_recepcion,
            r.id_recepcion_compra
    `,
        [id, recepcionId]
    );

    return result.rows;
};

const findByIdForUpdate = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            recepcion_compra
        WHERE
            id_recepcion_compra = $1
        FOR UPDATE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const anular = async (client, id, motivo) => {
    const result = await client.query(
        `
        UPDATE recepcion_compra
        SET
            estado = 'ANULADA',
            fecha_anulacion = CURRENT_TIMESTAMP,
            motivo_anulacion = $2
        WHERE
            id_recepcion_compra = $1
        RETURNING
            *
    `,
        [id, motivo]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    findByIdForUpdate,
    anular,
    findByFactura,
    create
};
