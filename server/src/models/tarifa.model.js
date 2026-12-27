const pool = require("../config/database");
const { obtenerVigenciaEditable } = require("../utils/vigencias");
const { createHttpError } = require("../utils/errors/http.error");

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT
            id_tarifa,
            id_gasolinera,
            id_terminal,
            valor_por_galon,
            vigente_desde::text, vigente_hasta::text, fecha_inicio::text,
            fecha_fin::text,
            estado,
            (SELECT nombre FROM gasolinera g WHERE g.id_gasolinera=tarifa.id_gasolinera) AS nombre_gasolinera,
            (SELECT nombre FROM terminal t WHERE t.id_terminal=tarifa.id_terminal) AS nombre_terminal
        FROM
            tarifa
        WHERE
            reemplazada_en IS NULL
        ORDER BY
            id_tarifa DESC
    `);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT
            id_tarifa,
            id_gasolinera,
            id_terminal,
            valor_por_galon,
            vigente_desde::text, vigente_hasta::text, fecha_inicio::text,
            fecha_fin::text,
            estado,
            (SELECT nombre FROM gasolinera g WHERE g.id_gasolinera=tarifa.id_gasolinera) AS nombre_gasolinera,
            (SELECT nombre FROM terminal t WHERE t.id_terminal=tarifa.id_terminal) AS nombre_terminal
        FROM
            tarifa
        WHERE
            id_tarifa = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (data, client = pool) => {
    if (data.estado === false) {
        throw createHttpError("Una nueva tarifa debe estar activa", 400);
    }
    const result = await client.query(`
        INSERT INTO tarifa (id_gasolinera, id_terminal, valor_por_galon, estado)
        VALUES ($1, $2, $3, $4)
        RETURNING id_tarifa, id_gasolinera, id_terminal, valor_por_galon, vigente_desde::text, vigente_hasta::text, fecha_inicio::text, fecha_fin::text, estado
    `, [data.id_gasolinera, data.id_terminal, data.valor_por_galon, data.estado]);
    return result.rows[0] ?? null;
};

const update = async (id, data, client = pool) => {
    const actual = await obtenerVigenciaEditable(client, "tarifa", "id_tarifa", id);
    if (!actual) {
        return null;
    }
    if (Number(actual.id_gasolinera) !== Number(data.id_gasolinera) || Number(actual.id_terminal) !== Number(data.id_terminal)) {
        throw createHttpError("No se pueden cambiar las referencias de una vigencia", 409);
    }
    if (data.estado === false) {
        return remove(id, client);
    }
    return create(data, client);
};

const remove = async (id, client = pool) => {
    const actual = await obtenerVigenciaEditable(client, "tarifa", "id_tarifa", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(
        `
        UPDATE tarifa
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE
            id_tarifa = $1
        RETURNING
            id_tarifa,
            id_gasolinera,
            id_terminal,
            valor_por_galon,
            vigente_desde::text, vigente_hasta::text, fecha_inicio::text,
            fecha_fin::text,
            estado
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const findVigenteForUpdate = async (client, idGasolinera, idTerminal, fecha, bloquear = true) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            tarifa
        WHERE
            id_gasolinera = $1
            AND id_terminal = $2
            AND estado
            AND reemplazada_en IS NULL
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> $3::timestamp
        ORDER BY
            id_tarifa
        ${bloquear ? 'FOR UPDATE' : ''}
    `,
        [idGasolinera, idTerminal, fecha]
    );

    return result.rows[0] ?? null;
};

module.exports = {
    findVigenteForUpdate,
    findAll,
    findById,
    create,
    update,
    remove
};
