const pool = require("../config/database");
const { obtenerVigenciaEditable } = require("../utils/vigencias");

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT
            *,
            vigente_desde::text AS vigente_desde,
            vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio,
            fecha_fin::text AS fecha_fin
        FROM
            configuracion_viatico
        ORDER BY
            configuracion_viatico.vigente_desde DESC,
            id_configuracion_viatico DESC
    `);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT
            *,
            vigente_desde::text AS vigente_desde,
            vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio,
            fecha_fin::text AS fecha_fin
        FROM
            configuracion_viatico
        WHERE
            id_configuracion_viatico = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(`
        INSERT INTO configuracion_viatico (importe_diario, observacion)
        VALUES ($1, $2)
        RETURNING *, vigente_desde::text AS vigente_desde, vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin
    `, [data.importe_diario, data.observacion]);
    return result.rows[0] ?? null;
};

const update = async (client, id, data) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_viatico", "id_configuracion_viatico", id);
    if (!actual) {
        return null;
    }
    return create(client, data);
};

const remove = async (client, id) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_viatico", "id_configuracion_viatico", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(
        `
        UPDATE configuracion_viatico
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE
            id_configuracion_viatico = $1
        RETURNING
            *,
            vigente_desde::text AS vigente_desde,
            vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio,
            fecha_fin::text AS fecha_fin
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findVigenteForShare = async (client, fecha, lock = true) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            configuracion_viatico
        WHERE
            tsrange(vigente_desde, vigente_hasta, '[)') @> $1::timestamp
        ${lock ? 'FOR SHARE' : ''}
    `,
        [fecha]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    findAll,
    findById,
    create,
    update,
    remove,
    findVigenteForShare
};
