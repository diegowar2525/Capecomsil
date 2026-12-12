const pool = require("../config/database");
const { obtenerVigenciaEditable } = require("../utils/vigencias");
const { createHttpError } = require("../utils/errors/http.error");

const findHistorialCostosRuta = async (client = pool) => (await client.query(`
    SELECT 'PEAJE:' || p.id_configuracion_peaje_trayecto AS clave, 'Peaje' AS concepto,
        t.id_trayecto, t.nombre AS nombre_trayecto, p.importe,
        p.vigente_desde::text, p.vigente_hasta::text, p.fecha_inicio::text, p.observacion
    FROM configuracion_peaje_trayecto p JOIN trayecto t USING (id_trayecto)
    UNION ALL
    SELECT 'VIATICO_RUTA:' || v.id_configuracion_viatico_trayecto, 'Viático por viaje',
        t.id_trayecto, t.nombre, v.importe,
        v.vigente_desde::text, v.vigente_hasta::text, v.fecha_inicio::text, NULL
    FROM configuracion_viatico_trayecto v JOIN trayecto t USING (id_trayecto)
    UNION ALL
    SELECT 'VIATICO_DIARIO:' || v.id_configuracion_viatico, 'Viático diario',
        NULL, NULL, v.importe_diario,
        v.vigente_desde::text, v.vigente_hasta::text, v.fecha_inicio::text, v.observacion
    FROM configuracion_viatico v
    ORDER BY vigente_desde DESC, clave
`)).rows;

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
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> $2::timestamp
        FOR SHARE
    `,
        [id, fecha]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    findHistorialCostosRuta,
    findAll,
    findById,
    create,
    update,
    remove,
    findVigenteForShare
};
