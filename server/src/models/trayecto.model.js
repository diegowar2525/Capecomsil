const pool = require("../config/database");

const consulta = `
        SELECT
            t.*,
            p.importe AS peaje,
            p.fecha_inicio::text AS peaje_desde,
            p.fecha_fin::text AS peaje_hasta,
            p.vigente_desde::text AS peaje_vigente_desde,
            p.vigente_hasta::text AS peaje_vigente_hasta,
            vc.importe AS viatico,
            vc.vigente_desde::text AS viatico_vigente_desde,
            vc.vigente_hasta::text AS viatico_vigente_hasta,
            COALESCE(tor.nombre, gor.nombre) AS nombre_origen,
            COALESCE(tde.nombre, gde.nombre) AS nombre_destino
        FROM
            trayecto t
            LEFT JOIN configuracion_peaje_trayecto p ON p.id_trayecto=t.id_trayecto
                AND p.vigente_desde <= timezone('America/Guayaquil', statement_timestamp())
                AND (p.vigente_hasta IS NULL OR p.vigente_hasta > timezone('America/Guayaquil', statement_timestamp()))
            LEFT JOIN terminal tor ON tor.id_terminal = t.id_terminal_origen
            LEFT JOIN configuracion_viatico_trayecto vc ON vc.id_trayecto=t.id_trayecto
                AND tsrange(vc.vigente_desde,vc.vigente_hasta,'[)') @> timezone('America/Guayaquil',statement_timestamp())
            LEFT JOIN gasolinera gor ON gor.id_gasolinera = t.id_gasolinera_origen
            LEFT JOIN terminal tde ON tde.id_terminal = t.id_terminal_destino
            LEFT JOIN gasolinera gde ON gde.id_gasolinera = t.id_gasolinera_destino
    `;

const findAll = async (client = pool) => {
    const result = await client.query(`${consulta} ORDER BY t.id_trayecto`);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(`${consulta} WHERE t.id_trayecto=$1`, [id]);

    return result.rows[0] ?? null;
};

const findHistorialViaticos = async (id, client = pool) => (await client.query(`
    SELECT id_configuracion_viatico_trayecto, importe,
           vigente_desde::text, vigente_hasta::text
    FROM configuracion_viatico_trayecto WHERE id_trayecto = $1
    ORDER BY vigente_desde DESC
`, [id])).rows;

const create = async (data, client = pool) => {
    const result = await client.query(
        `
        INSERT INTO
            trayecto (
                id_terminal_origen,
                id_gasolinera_origen,
                id_terminal_destino,
                id_gasolinera_destino,
                kilometros,
                estado,
                observacion
            )
        VALUES
            ($1, $2, $3, $4, $5, $6, $7)
        RETURNING
            *
    `,
        [
            data.id_terminal_origen,
            data.id_gasolinera_origen,
            data.id_terminal_destino,
            data.id_gasolinera_destino,
            data.kilometros,
            data.estado,
            data.observacion
        ]
    );

    return result.rows[0] ?? null;
};

const update = async (id, data, client = pool) => {
    const result = await client.query(
        `
        UPDATE trayecto
        SET
            id_terminal_origen = $1,
            id_gasolinera_origen = $2,
            id_terminal_destino = $3,
            id_gasolinera_destino = $4,
            kilometros = $5,
            estado = $6,
            observacion = $7
        WHERE
            id_trayecto = $8
        RETURNING
            *
    `,
        [
            data.id_terminal_origen,
            data.id_gasolinera_origen,
            data.id_terminal_destino,
            data.id_gasolinera_destino,
            data.kilometros,
            data.estado,
            data.observacion,
            id
        ]
    );

    return result.rows[0] ?? null;
};

const remove = async (id, client = pool) => {
    const result = await client.query(
        `
        DELETE FROM trayecto
        WHERE
            id_trayecto = $1
        RETURNING
            *
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findByIdForShare = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            trayecto
        WHERE
            id_trayecto = $1
        FOR SHARE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    findHistorialViaticos,
    findAll,
    findById,
    create,
    update,
    remove,
    findByIdForShare
};
