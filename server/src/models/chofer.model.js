const pool = require("../config/database");

const periodosAdicionales = `COALESCE((
    SELECT jsonb_agg(jsonb_build_object('fecha_inicio', p.fecha_inicio, 'fecha_fin', p.fecha_fin)
        ORDER BY p.fecha_inicio)
    FROM chofer_periodo_adicional p WHERE p.id_chofer = chofer.id_chofer
), '[]'::jsonb) AS periodos_adicionales`;

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT
            id_chofer,
            nombre,
            cedula,
            telefono,
            tipo_remuneracion,
            fecha_inicio_trabajo::text,
            fecha_fin_trabajo::text,
            ${periodosAdicionales},
            imagen_url,
            estado
        FROM
            chofer
        ORDER BY
            id_chofer DESC
    `);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const query = `
        SELECT
            id_chofer,
            nombre,
            cedula,
            telefono,
            tipo_remuneracion,
            fecha_inicio_trabajo::text,
            fecha_fin_trabajo::text,
            ${periodosAdicionales},
            imagen_url,
            estado
        FROM
            chofer
        WHERE
            id_chofer = $1;
    `;
    const { rows } = await client.query(query, [id]);
    return rows[0] ?? null;
};

const create = async (
    { nombre, cedula, telefono, tipo_remuneracion, imagen_url, estado, fecha_inicio_trabajo, fecha_fin_trabajo },
    client = pool
) => {
    const result = await client.query(
        `
        INSERT INTO
            chofer (nombre, cedula, telefono, tipo_remuneracion, imagen_url, estado, fecha_inicio_trabajo, fecha_fin_trabajo)
        VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
            *;
    `,
        [nombre, cedula, telefono, tipo_remuneracion, imagen_url, estado, fecha_inicio_trabajo, fecha_fin_trabajo]
    );

    return result.rows[0] ?? null;
};

const update = async (
    id,
    { nombre, cedula, telefono, tipo_remuneracion, imagen_url, estado, fecha_inicio_trabajo, fecha_fin_trabajo },
    client = pool
) => {
    const result = await client.query(
        `
        UPDATE chofer
        SET
            nombre = $1,
            cedula = $2,
            telefono = $3,
            tipo_remuneracion = $4,
            imagen_url = $5,
            estado = $6,
            fecha_inicio_trabajo = $8,
            fecha_fin_trabajo = $9
        WHERE
            id_chofer = $7
        RETURNING
            *;
    `,
        [nombre, cedula, telefono, tipo_remuneracion, imagen_url, estado, id, fecha_inicio_trabajo, fecha_fin_trabajo]
    );

    return result.rows[0] ?? null;
};

const remove = async (id, client = pool) => {
    const result = await client.query(
        `
        DELETE FROM chofer
        WHERE
            id_chofer = $1
        RETURNING
            *;
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findByIdForShare = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            id_chofer
        FROM
            chofer
        WHERE
            id_chofer = $1
        FOR SHARE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const guardarPeriodosAdicionales = async (id, periodos, anteriores, client) => {
    for (const periodo of periodos) {
        await client.query(`
            INSERT INTO chofer_periodo_adicional (id_chofer, fecha_inicio, fecha_fin)
            VALUES ($1, $2, $3)
            ON CONFLICT (id_chofer, fecha_inicio) DO UPDATE SET fecha_fin = EXCLUDED.fecha_fin
        `, [id, periodo.fecha_inicio, periodo.fecha_fin]);
    }
    await client.query(`
        WITH anteriores AS (
            SELECT daterange(fecha_inicio, fecha_fin, '[]') AS periodo
            FROM jsonb_to_recordset($2::jsonb) AS p(fecha_inicio date, fecha_fin date)
        )
        SELECT recalcular_remuneracion(r.id_chofer, r.fecha)
        FROM remuneracion_chofer r WHERE r.id_chofer = $1 AND
            EXISTS (SELECT 1 FROM anteriores a WHERE a.periodo @> r.fecha)
            IS DISTINCT FROM EXISTS (
                SELECT 1 FROM chofer_periodo_adicional p WHERE p.id_chofer = r.id_chofer
                    AND daterange(p.fecha_inicio, p.fecha_fin, '[]') @> r.fecha
            )
        ORDER BY r.fecha
    `, [id, JSON.stringify(anteriores)]);
};

module.exports = {
    guardarPeriodosAdicionales,
    findByIdForShare,
    findAll,
    findById,
    create,
    update,
    remove
};
