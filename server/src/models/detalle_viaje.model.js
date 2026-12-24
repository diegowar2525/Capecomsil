const pool = require("../config/database");

// Campo de consulta compatible con la API anterior; ya no es una columna de la entrega.
const liquidacionVigente = `(SELECT dl.id_liquidacion FROM detalle_liquidacion dl
    JOIN liquidacion l USING(id_liquidacion) WHERE dl.id_detalle_viaje=d.id_detalle_viaje
    AND l.estado<>'ANULADA') AS id_liquidacion`;

const findByViaje = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT 
            d.*, vigente.id_liquidacion, vigente.estado AS estado_liquidacion,

            g.nombre AS nombre_gasolinera, 
            te.nombre AS nombre_terminal,
            p.nombre AS nombre_producto_transportado, 
            p.unidad_medida
        FROM detalle_viaje d
        JOIN gasolinera g USING (id_gasolinera) JOIN terminal te USING (id_terminal)
        JOIN producto_transportado p USING (id_producto_transportado)
        LEFT JOIN LATERAL (
            SELECT l.id_liquidacion, l.estado
            FROM detalle_liquidacion dl JOIN liquidacion l USING (id_liquidacion)
            WHERE dl.id_detalle_viaje=d.id_detalle_viaje AND l.estado<>'ANULADA'
        ) vigente ON true
        WHERE d.id_viaje=$1 ORDER BY d.id_detalle_viaje`,
        [id]
    );

    return result.rows;
};

const findByViajeForUpdate = async (client, id) => {
    const result = await client.query(
        `
        SELECT d.*, ${liquidacionVigente} FROM detalle_viaje d WHERE id_viaje=$1
        ORDER BY id_detalle_viaje FOR UPDATE OF d`,
        [id]
    );

    return result.rows;
};

const create = async (client, id, detalle, tarifa) => {
    const result = await client.query(
        `
        INSERT INTO
            detalle_viaje (
                id_viaje,
                id_tarifa,
                id_tarifa_capacidad,
                id_terminal,
                id_producto_transportado,
                galones,
                tarifa_aplicada,
                valor_transporte
            )
        VALUES
            ($1, $2, $6, $7, $3, $4, $5, round($4::numeric * $5::numeric, 2))
        RETURNING
            *
    `,
        [
            id,
            tarifa.id_tarifa ?? null,
            detalle.id_producto_transportado,
            detalle.galones,
            tarifa.valor_por_galon,
            tarifa.id_tarifa_capacidad ?? null,
            detalle.id_terminal
        ]
    );

    return result.rows[0] ?? null;
};

const update = async (client, id, detalle, tarifa) => {
    const result = await client.query(
        `UPDATE detalle_viaje SET id_tarifa=$2, id_producto_transportado=$3,
         galones=$4, tarifa_aplicada=$5, valor_transporte=round($4::numeric*$5::numeric,2), id_tarifa_capacidad=$6, id_terminal=$7
         WHERE id_detalle_viaje=$1 RETURNING *`,
        [id, tarifa.id_tarifa ?? null, detalle.id_producto_transportado, detalle.galones, tarifa.valor_por_galon, tarifa.id_tarifa_capacidad ?? null, detalle.id_terminal]
    );
    return result.rows[0] ?? null;
};

const remove = async (client, id) => {
    const result = await client.query(`DELETE FROM detalle_viaje WHERE id_detalle_viaje=$1 RETURNING id_detalle_viaje`, [id]);
    return result.rows[0] ?? null;
};

const hasHistorialLiquidacion = async (client, id) => {
    const result = await client.query(
        `SELECT EXISTS(SELECT 1 FROM detalle_liquidacion WHERE id_detalle_viaje=$1) AS existe`, [id]
    );
    return result.rows[0].existe;
};

module.exports = {
    update,
    remove,
    hasHistorialLiquidacion,
    findByViaje,
    findByViajeForUpdate,
    create
};
