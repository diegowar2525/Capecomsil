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
            configuracion_remuneracion
        WHERE reemplazada_en IS NULL
        ORDER BY
            configuracion_remuneracion.vigente_desde DESC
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
            configuracion_remuneracion
        WHERE
            id_configuracion_remuneracion = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(`
        INSERT INTO configuracion_remuneracion (importe_diario, adicional_dia_especial, observacion)
        VALUES ($1, $2, $3)
        RETURNING *, vigente_desde::text AS vigente_desde, vigente_hasta::text AS vigente_hasta,
            fecha_inicio::text AS fecha_inicio, fecha_fin::text AS fecha_fin
    `, [data.importe_diario, data.adicional_dia_especial, data.observacion]);
    return result.rows[0] ?? null;
};

const update = async (client, id, data) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_remuneracion", "id_configuracion_remuneracion", id);
    if (!actual) {
        return null;
    }
    return create(client, data);
};

const remove = async (client, id) => {
    const actual = await obtenerVigenciaEditable(client, "configuracion_remuneracion", "id_configuracion_remuneracion", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(
        `
        UPDATE configuracion_remuneracion
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE
            id_configuracion_remuneracion = $1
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

module.exports = {
    findAll,
    findById,
    create,
    update,
    remove
};
