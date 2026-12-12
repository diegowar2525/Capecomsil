const pool = require("../config/database");

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT
            id_vehiculo,
            placa,
            vehiculo.id_marca,
            ma.nombre AS marca,
            vehiculo.id_modelo,
            COALESCE(mo.nombre, vehiculo.modelo_anterior) AS modelo,
            anio,
            capacidad_transporte,
            capacidad_combustible,
            kilometraje_base,
            to_char(fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km,
            vehiculo.imagen_url,
            vehiculo.estado,
            vehiculo.id_chofer_habitual,
            ch.nombre AS chofer_habitual,
            ch.estado AS chofer_habitual_activo
        FROM
            vehiculo LEFT JOIN marca ma USING(id_marca) LEFT JOIN modelo mo ON mo.id_modelo=vehiculo.id_modelo
            LEFT JOIN chofer ch ON ch.id_chofer=vehiculo.id_chofer_habitual
        ORDER BY
            id_vehiculo DESC
    `);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT
            id_vehiculo,
            placa,
            vehiculo.id_marca,
            ma.nombre AS marca,
            vehiculo.id_modelo,
            COALESCE(mo.nombre, vehiculo.modelo_anterior) AS modelo,
            anio,
            capacidad_transporte,
            capacidad_combustible,
            kilometraje_base,
            to_char(fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km,
            vehiculo.imagen_url,
            vehiculo.estado,
            vehiculo.id_chofer_habitual,
            ch.nombre AS chofer_habitual,
            ch.estado AS chofer_habitual_activo
        FROM
            vehiculo LEFT JOIN marca ma USING(id_marca) LEFT JOIN modelo mo ON mo.id_modelo=vehiculo.id_modelo
            LEFT JOIN chofer ch ON ch.id_chofer=vehiculo.id_chofer_habitual
        WHERE
            id_vehiculo = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (
    {
        placa,
        id_marca,
        id_modelo,
        anio,
        capacidad_transporte,
        capacidad_combustible,
        kilometraje_base,
        fecha_inicio_control_km,
        imagen_url,
        estado,
        id_chofer_habitual
    },
    client = pool
) => {
    const result = await client.query(
        `
        INSERT INTO
            vehiculo (
                placa,
                id_marca,
                id_modelo,
                anio,
                capacidad_transporte,
                capacidad_combustible,
                kilometraje_base,
                fecha_inicio_control_km,
                imagen_url,
                estado,
                id_chofer_habitual
            )
        VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING
            *,
            to_char(fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km
    `,
        [
            placa,
            id_marca,
            id_modelo,
            anio,
            capacidad_transporte,
            capacidad_combustible,
            kilometraje_base,
            fecha_inicio_control_km,
            imagen_url,
            estado,
            id_chofer_habitual
        ]
    );

    return result.rows[0] ?? null;
};

const update = async (
    id,
    {
        placa,
        id_marca,
        id_modelo,
        anio,
        capacidad_transporte,
        capacidad_combustible,
        kilometraje_base,
        fecha_inicio_control_km,
        imagen_url,
        estado,
        id_chofer_habitual
    },
    client = pool
) => {
    const result = await client.query(
        `
        UPDATE vehiculo
        SET
            placa = $1,
            id_marca = $2,
            modelo_anterior = CASE WHEN id_modelo IS NOT NULL OR $3::integer IS NOT NULL THEN NULL ELSE modelo_anterior END,
            id_modelo = $3,
            anio = $4,
            capacidad_transporte = $5,
            capacidad_combustible = $6,
            kilometraje_base = $7,
            fecha_inicio_control_km = $8,
            imagen_url = $9,
            estado = $10,
            id_chofer_habitual = $12
        WHERE
            id_vehiculo = $11
        RETURNING
            *,
            to_char(fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km
    `,
        [
            placa,
            id_marca,
            id_modelo,
            anio,
            capacidad_transporte,
            capacidad_combustible,
            kilometraje_base,
            fecha_inicio_control_km,
            imagen_url,
            estado,
            id,
            id_chofer_habitual
        ]
    );

    return result.rows[0] ?? null;
};

const remove = async (id, client = pool) => {
    const result = await client.query(
        `
        DELETE FROM vehiculo
        WHERE
            id_vehiculo = $1
        RETURNING
            *,
            to_char(fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findByIdForShare = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            id_vehiculo
        FROM
            vehiculo
        WHERE
            id_vehiculo = $1
        FOR SHARE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const getCapacidadViaje = async (client, id, cantidades) => {
    const result = await client.query(
        `
        SELECT
            capacidad_transporte,
            capacidad_combustible,
            capacidad_transporte >= (
                SELECT
                    COALESCE(SUM(n), 0)
                FROM
                    unnest($2::numeric[]) AS n
            ) AS suficiente
        FROM
            vehiculo
        WHERE
            id_vehiculo = $1
    `,
        [id, cantidades]
    );
    // El vehículo debe permanecer bloqueado mientras se valida y registra el viaje.

    return result.rows[0] ?? null;
};

const getKilometraje = async (id, hasta, client = pool) => {
    const result = await client.query(
        `
        WITH
            corte AS (
                SELECT
                    COALESCE($2::timestamp, CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil') hasta
            )
        SELECT
            v.id_vehiculo,
            v.placa,
            v.kilometraje_base,
            to_char(v.fecha_inicio_control_km, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inicio_control_km,
            to_char(corte.hasta, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_corte,
            kilometraje_vehiculo (v.id_vehiculo, corte.hasta) AS kilometraje_estimado,
            kilometraje_vehiculo (v.id_vehiculo, corte.hasta) - v.kilometraje_base AS kilometros_acumulados,
            CASE
                WHEN v.fecha_inicio_control_km IS NULL
                OR corte.hasta < v.fecha_inicio_control_km THEN 'SIN_CONFIGURAR'
                ELSE 'CONFIGURADO'
            END AS estado_control
        FROM
            vehiculo v
            CROSS JOIN corte
        WHERE
            v.id_vehiculo = $1
    `,
        [id, hasta]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    getKilometraje,
    getCapacidadViaje,
    findByIdForShare,
    findAll,
    findById,
    create,
    update,
    remove
};
