const pool = require("../config/database");
const { obtenerVigenciaEditable } = require("../utils/vigencias");
const { createHttpError } = require("../utils/errors/http.error");

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT
            *,
            (SELECT nombre FROM trayecto t WHERE t.id_trayecto=configuracion_peaje_trayecto.id_trayecto) AS nombre_trayecto,
            vigente_desde::text AS vigente_desde,
            vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio,
            fecha_fin::text AS fecha_fin
        FROM
            configuracion_peaje_trayecto
        WHERE reemplazada_en IS NULL
        ORDER BY
            configuracion_peaje_trayecto.vigente_desde DESC,
            id_configuracion_peaje_trayecto DESC
    `);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT
            *,
            (SELECT nombre FROM trayecto t WHERE t.id_trayecto=configuracion_peaje_trayecto.id_trayecto) AS nombre_trayecto,
            vigente_desde::text AS vigente_desde,
            vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio,
            fecha_fin::text AS fecha_fin
        FROM
            configuracion_peaje_trayecto
        WHERE
            id_configuracion_peaje_trayecto = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(`
        INSERT INTO configuracion_peaje_trayecto (id_trayecto, importe, observacion)
        VALUES ($1, $2, $3)
        RETURNING *, vigente_desde::text AS vigente_desde, vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin
    `, [data.id_trayecto, data.importe, data.observacion]);
    return result.rows[0] ?? null;
};

const update = async (client, id, data) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_peaje_trayecto", "id_configuracion_peaje_trayecto", id);
    if (!actual) {
        return null;
    }
    if (Number(actual.id_trayecto) !== Number(data.id_trayecto)) {
        throw createHttpError("No se puede cambiar el trayecto de una vigencia", 409);
    }
    return create(client, data);
};

const remove = async (client, id) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_peaje_trayecto", "id_configuracion_peaje_trayecto", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(
        `
        UPDATE configuracion_peaje_trayecto
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE
            id_configuracion_peaje_trayecto = $1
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

const findVigenteForShare = async (client, id, fecha) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            configuracion_peaje_trayecto
        WHERE
            id_trayecto = $1
            AND reemplazada_en IS NULL
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> $2::timestamp
        FOR SHARE
    `,
        [id, fecha]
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
