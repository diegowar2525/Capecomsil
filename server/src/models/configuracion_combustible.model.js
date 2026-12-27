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
            configuracion_combustible
        WHERE
            reemplazada_en IS NULL
        ORDER BY
            configuracion_combustible.vigente_desde DESC,
            id_configuracion_combustible DESC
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
            configuracion_combustible
        WHERE
            id_configuracion_combustible = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(`
        INSERT INTO configuracion_combustible (consumo_galones_km, precio_por_galon, observacion)
        VALUES ($1, $2, $3)
        RETURNING *, vigente_desde::text AS vigente_desde, vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin
    `, [data.consumo_galones_km, data.precio_por_galon, data.observacion]);
    return result.rows[0] ?? null;
};

const update = async (client, id, data) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_combustible", "id_configuracion_combustible", id);
    if (!actual) {
        return null;
    }
    return create(client, data);
};

const remove = async (client, id) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_combustible", "id_configuracion_combustible", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(
        `
        UPDATE configuracion_combustible
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE
            id_configuracion_combustible = $1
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

const findVigenteForShare = async (client, fecha, bloquear = true) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            configuracion_combustible
        WHERE
            reemplazada_en IS NULL AND tsrange(vigente_desde, vigente_hasta, '[)') @> $1::timestamp
        ${bloquear ? 'FOR SHARE' : ''}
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
