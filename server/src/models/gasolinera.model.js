const pool = require("../config/database");
const select = `SELECT t.*, e.nombre AS nombre_empresa, c.id_provincia, c.nombre AS ciudad, p.nombre AS provincia,
        vigente.id_modalidad_tarifa, vigente.modalidad_actual, vigente.modalidad_vigente_desde
    FROM gasolinera t LEFT JOIN empresa e USING(id_empresa) LEFT JOIN ciudad c USING(id_ciudad) LEFT JOIN provincia p USING(id_provincia)
    LEFT JOIN LATERAL (
        SELECT m.id_modalidad_tarifa, m.modalidad AS modalidad_actual, m.vigente_desde::text AS modalidad_vigente_desde
        FROM modalidad_tarifa_gasolinera m
        WHERE m.id_gasolinera = t.id_gasolinera
          AND m.reemplazada_en IS NULL
          AND tsrange(m.vigente_desde, m.vigente_hasta, '[)') @> timezone('America/Guayaquil', statement_timestamp())
        ORDER BY m.vigente_desde DESC, m.id_modalidad_tarifa DESC
        LIMIT 1
    ) vigente ON true`;
const findAll = async (client = pool) => (await client.query(`${select} ORDER BY id_gasolinera`)).rows;
const findById = async (id, client = pool) => (await client.query(`${select} WHERE id_gasolinera = $1`, [id])).rows[0] ?? null;

const create = async (data, client = pool) => {
    const {
        nombre,
        ruc,
        direccion,
        telefono,
        correo,
        representante_legal,
        agente_retencion,
        estado,
        id_ciudad,
        id_empresa
    } = data;
    const result = await client.query(
        `
        INSERT INTO
            gasolinera (
                nombre,
                ruc,
                direccion,
                telefono,
                correo,
                representante_legal,
                agente_retencion,
                estado,
                id_ciudad,
                id_empresa
            )
        VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING
            *
    `,
        [nombre, ruc, direccion, telefono, correo, representante_legal, agente_retencion, estado, id_ciudad, id_empresa]
    );

    return result.rows[0] ?? null;
};

const update = async (id, data, client = pool) => {
    const {
        nombre,
        ruc,
        direccion,
        telefono,
        correo,
        representante_legal,
        agente_retencion,
        estado,
        id_ciudad,
        id_empresa
    } = data;
    const result = await client.query(
        `
        UPDATE gasolinera
        SET
            nombre = $1,
            ruc = $2,
            direccion = $3,
            telefono = $4,
            correo = $5,
            representante_legal = $6,
            agente_retencion = $7,
            estado = $8, id_ciudad = $9, id_empresa = $10
        WHERE
            id_gasolinera = $11
        RETURNING
            *
    `,
        [
            nombre,
            ruc,
            direccion,
            telefono,
            correo,
            representante_legal,
            agente_retencion,
            estado,
            id_ciudad,
            id_empresa,
            id
        ]
    );

    return result.rows[0] ?? null;
};

const remove = async (id, client = pool) => {
    const result = await client.query(
        `
        DELETE FROM gasolinera
        WHERE
            id_gasolinera = $1
        RETURNING
            *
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
