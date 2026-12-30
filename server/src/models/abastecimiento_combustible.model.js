const pool = require("../config/database");

const select = `
        SELECT
            a.*, v.placa, p.nombre AS nombre_proveedor,
            to_char(a.fecha_hora_exacta, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora,
            to_char(a.fecha_hora_exacta, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora_exacta,
            a.monto,
            a.id_proveedor,
            a.numero_comprobante,
            a.estado,
            a.motivo_anulacion,
            to_char(a.fecha_anulacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_anulacion
        FROM
            abastecimiento_combustible a
            JOIN vehiculo v ON v.id_vehiculo = a.id_vehiculo
            LEFT JOIN proveedor p ON p.id_proveedor = a.id_proveedor
    `;

const findAll = async (filtros, client = pool) => {
    const result = await client.query(
        `${select}
    WHERE ($1::int IS NULL OR a.id_vehiculo=$1) AND ($2::int IS NULL OR a.id_proveedor=$2)
    AND ($3::date IS NULL OR a.fecha_hora >= $3::date)
    AND ($4::date IS NULL OR a.fecha_hora < $4::date + INTERVAL '1 day')
    AND ($5::text IS NULL OR a.estado=$5)
    ORDER BY a.fecha_hora_exacta DESC,a.kilometraje_odometro DESC NULLS LAST,a.id_abastecimiento_combustible DESC LIMIT $6 OFFSET $7`,
        [
            filtros.id_vehiculo,
            filtros.id_proveedor,
            filtros.fecha_desde,
            filtros.fecha_hasta,
            filtros.estado,
            filtros.limit,
            filtros.offset
        ]
    );

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(`${select} WHERE a.id_abastecimiento_combustible=$1`, [id]);

    return result.rows[0] ?? null;
};

const findByIdForUpdate = async (client, id) => {
    const result = await client.query(`${select} WHERE a.id_abastecimiento_combustible=$1 FOR UPDATE OF a`, [id]);
    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(
        `
        INSERT INTO
            abastecimiento_combustible (
                id_vehiculo,
                monto, id_proveedor, numero_comprobante,
                fecha_hora,
                fecha_hora_exacta,
                kilometraje_odometro,
                galones,
                tanque_lleno,
                observacion
            )
        VALUES
            ($1, $2, $8, $9, $3::timestamp::date, $3::timestamp, $4, $5, $6, $7)
        RETURNING
            id_abastecimiento_combustible
    `,
        [
            data.id_vehiculo,
            data.monto,
            data.fecha_hora,
            data.kilometraje_odometro,
            data.galones,
            data.tanque_lleno,
            data.observacion, data.id_proveedor, data.numero_comprobante
        ]
    );

    return result.rows[0] ?? null;
};

const validarOdometro = async (client, data, excluirId = null) => {
    const result = await client.query(
        `
        SELECT
            EXISTS (
                SELECT
                    1
                FROM
                    abastecimiento_combustible a
                WHERE
                    a.id_vehiculo = $1
                    AND a.estado = 'REGISTRADO'
                    AND ($4::integer IS NULL OR a.id_abastecimiento_combustible <> $4)
                    AND (
                        (
                            a.fecha_hora_exacta < $2::timestamp
                            AND a.kilometraje_odometro > $3::numeric
                        )
                        OR (
                            a.fecha_hora_exacta > $2::timestamp
                            AND a.kilometraje_odometro < $3::numeric
                        )
                        OR (a.fecha_hora_exacta = $2::timestamp AND a.kilometraje_odometro = $3::numeric)
                    )
            ) AS conflicto
    `,
        [data.id_vehiculo, data.fecha_hora, data.kilometraje_odometro, excluirId]
    );

    return result.rows[0].conflicto;
};

const update = async (client, id, data) => (await client.query(`
    UPDATE abastecimiento_combustible
    SET id_vehiculo=$2, monto=$3, id_proveedor=$4, numero_comprobante=$5,
        fecha_hora=$6::timestamp::date, fecha_hora_exacta=$6::timestamp,
        kilometraje_odometro=$7, galones=$8, tanque_lleno=$9, observacion=$10
    WHERE id_abastecimiento_combustible=$1 AND estado='REGISTRADO'
    RETURNING id_abastecimiento_combustible
`, [id, data.id_vehiculo, data.monto, data.id_proveedor, data.numero_comprobante,
    data.fecha_hora, data.kilometraje_odometro, data.galones, data.tanque_lleno, data.observacion])).rows[0] ?? null;

const anular = async (client,id,motivo) => (await client.query(`UPDATE abastecimiento_combustible
 SET estado='ANULADO',fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',motivo_anulacion=$2
 WHERE id_abastecimiento_combustible=$1 AND estado='REGISTRADO' RETURNING *`,[id,motivo])).rows[0];

module.exports = { anular,
    findAll,
    findById,
    findByIdForUpdate,
    create,
    update,
    validarOdometro
};
