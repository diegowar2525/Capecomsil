const pool = require("../config/database");

const fechas = `fecha_inicio::text AS fecha_inicio`;

const findAll = async (client = pool, rango = [null, null]) => {
    const result = await client.query(`
        SELECT mantenimiento.*, ${fechas}, vehiculo.placa, proveedor.nombre AS nombre_proveedor
        FROM mantenimiento
        JOIN vehiculo USING (id_vehiculo)
        LEFT JOIN proveedor USING (id_proveedor)
        WHERE ($1::date IS NULL OR mantenimiento.fecha_inicio >= $1)
          AND ($2::date IS NULL OR mantenimiento.fecha_inicio < $2::date + 1)
        ORDER BY id_mantenimiento DESC
    `, rango);

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT mantenimiento.*, ${fechas}, vehiculo.placa, proveedor.nombre AS nombre_proveedor
        FROM mantenimiento
        JOIN vehiculo USING (id_vehiculo)
        LEFT JOIN proveedor USING (id_proveedor)
        WHERE id_mantenimiento = $1
        `,
        [id]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(
        `
        INSERT INTO mantenimiento (
            id_vehiculo, id_proveedor, fecha_inicio, tipo, monto, descripcion, observacion, clase, id_factura_proveedor,
            id_tipo_trabajo_mantenimiento
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *, ${fechas}
        `,
        [
            data.id_vehiculo,
            data.id_proveedor,
            data.fecha_inicio,
            data.tipo,
            data.monto,
            data.descripcion,
            data.observacion,
            data.clase,
            data.id_factura_proveedor,
            data.id_tipo_trabajo_mantenimiento ?? null
        ]
    );

    return result.rows[0] ?? null;
};

const findByIdForUpdate = async (client, id) => {
    const result = await client.query(
        `SELECT *, ${fechas} FROM mantenimiento WHERE id_mantenimiento=$1 FOR UPDATE`,
        [id]
    );

    return result.rows[0] ?? null;
};

const anular = async (client, id, motivo) => {
    const result = await client.query(
        `UPDATE mantenimiento SET estado='ANULADO', fecha_anulacion=CURRENT_TIMESTAMP, motivo_anulacion=$2 WHERE id_mantenimiento=$1 RETURNING *, ${fechas}`,
        [id, motivo]
    );

    return result.rows[0] ?? null;
};


module.exports = {
    findByIdForUpdate,
    anular,
    findAll,
    findById,
    create
};
