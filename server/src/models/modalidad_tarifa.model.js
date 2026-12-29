const pool = require("../config/database");

const fields = `
    id_modalidad_tarifa, id_gasolinera, modalidad,
    vigente_desde::text, vigente_hasta::text, fecha_inicio::text, fecha_fin::text, fecha_creacion
`;

const findAll = async (idGasolinera, client = pool) => {
    const result = await client.query(`
        SELECT ${fields}, (SELECT nombre FROM gasolinera g WHERE g.id_gasolinera=modalidad_tarifa_gasolinera.id_gasolinera) AS nombre_gasolinera
        FROM modalidad_tarifa_gasolinera
        WHERE ($1::integer IS NULL OR id_gasolinera = $1)
        ORDER BY id_gasolinera, vigente_desde DESC
    `, [idGasolinera]);
    return result.rows;
};

const findVigente = async (client, idGasolinera, fecha, bloquear = true) => {
    const result = await client.query(`
        SELECT ${fields}
        FROM modalidad_tarifa_gasolinera
        WHERE id_gasolinera = $1
            AND reemplazada_en IS NULL
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> $2::timestamp
        ${bloquear ? 'FOR UPDATE' : ''}
    `, [idGasolinera, fecha]);
    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(`
        INSERT INTO modalidad_tarifa_gasolinera (id_gasolinera, modalidad)
        VALUES ($1, $2) RETURNING ${fields}
    `, [data.id_gasolinera, data.modalidad]);
    return result.rows[0] ?? null;
};

const close = async (client, id) => {
    const result = await client.query(`
        WITH corte AS (SELECT timezone('America/Guayaquil', clock_timestamp()) AS instante)
        UPDATE modalidad_tarifa_gasolinera
        SET vigente_hasta = corte.instante
        FROM corte
        WHERE id_modalidad_tarifa = $1
            AND reemplazada_en IS NULL
            AND vigente_desde < corte.instante
            AND tsrange(vigente_desde, vigente_hasta, '[)') @> corte.instante
        RETURNING ${fields}
    `, [id]);
    return result.rows[0] ?? null;
};

module.exports = { findAll, findVigente, create, close };
