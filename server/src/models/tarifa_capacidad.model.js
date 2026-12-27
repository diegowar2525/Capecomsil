const pool = require("../config/database");
const { obtenerVigenciaEditable } = require("../utils/vigencias");
const { createHttpError } = require("../utils/errors/http.error");

const fields = `
    id_tarifa_capacidad, id_gasolinera, capacidad_galones, valor_por_galon,
    vigente_desde::text, vigente_hasta::text, fecha_inicio::text, fecha_fin::text, estado
`;

const findAll = async (client = pool) => {
    const result = await client.query(`
        SELECT ${fields}, (SELECT nombre FROM gasolinera g WHERE g.id_gasolinera=tarifa_capacidad.id_gasolinera) AS nombre_gasolinera
        FROM tarifa_capacidad
        WHERE reemplazada_en IS NULL
        ORDER BY id_tarifa_capacidad DESC
    `);
    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(`
        SELECT ${fields}, (SELECT nombre FROM gasolinera g WHERE g.id_gasolinera=tarifa_capacidad.id_gasolinera) AS nombre_gasolinera
        FROM tarifa_capacidad
        WHERE id_tarifa_capacidad = $1
    `, [id]);
    return result.rows[0] ?? null;
};

const findVigente = async (client, idGasolinera, capacidad, fecha, bloquear = true) => {
    const result = await client.query(`
        SELECT ${fields}
        FROM tarifa_capacidad
        WHERE id_gasolinera = $1
            AND capacidad_galones = $2::numeric
            AND estado
            AND reemplazada_en IS NULL
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> $3::timestamp
        ${bloquear ? 'FOR UPDATE' : ''}
    `, [idGasolinera, capacidad, fecha]);
    return result.rows[0] ?? null;
};

const create = async (data, client = pool) => {
    if (data.estado === false) {
        throw createHttpError("Una nueva tarifa debe estar activa", 400);
    }
    const result = await client.query(`
        INSERT INTO tarifa_capacidad (id_gasolinera, capacidad_galones, valor_por_galon, estado)
        VALUES ($1, $2, $3, $4)
        RETURNING ${fields}
    `, [data.id_gasolinera, data.capacidad_galones, data.valor_por_galon, data.estado]);
    return result.rows[0] ?? null;
};

const update = async (id, data, client = pool) => {
    const actual = await obtenerVigenciaEditable(client, "tarifa_capacidad", "id_tarifa_capacidad", id);
    if (!actual) {
        return null;
    }
    if (Number(actual.id_gasolinera) !== Number(data.id_gasolinera) || Number(actual.capacidad_galones) !== Number(data.capacidad_galones)) {
        throw createHttpError("No se pueden cambiar las referencias de una vigencia", 409);
    }
    if (data.estado === false) {
        return remove(id, client);
    }
    return create(data, client);
};

const remove = async (id, client = pool) => {
    const actual = await obtenerVigenciaEditable(client, "tarifa_capacidad", "id_tarifa_capacidad", id);
    if (!actual) {
        return null;
    }
    const result = await client.query(`
        UPDATE tarifa_capacidad
        SET vigente_hasta = timezone('America/Guayaquil', clock_timestamp())
        WHERE id_tarifa_capacidad = $1
        RETURNING ${fields}
    `, [id]);
    return result.rows[0] ?? null;
};

module.exports = { findAll, findById, findVigente, create, update, remove };
