const pool = require("../config/database");

const resumenEntregas = `
    COUNT(DISTINCT d.id_gasolinera)::int AS cantidad_entregas,
    COALESCE(jsonb_object_agg(d.id_producto_transportado, p.nombre)
        FILTER (WHERE p.id_producto_transportado IS NOT NULL), '{}'::jsonb) AS combustibles_transportados`;

const consulta = `
        SELECT
            v.*,
            to_char(v.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
            v.instante_configuracion::text AS instante_configuracion,
            veh.placa,
            ch.nombre AS nombre_chofer,
            COALESCE(t.total_galones, 0)::text AS total_galones,
            COALESCE(t.valor_transporte, 0)::text AS valor_transporte,
            t.cantidad_entregas,
            t.combustibles_transportados,
            (
                SELECT
                    COALESCE(SUM(kilometros), 0)::text
                FROM
                    tramo_viaje
                WHERE
                    id_viaje = v.id_viaje
            ) AS kilometros_recorridos
        FROM
            viaje v
            JOIN vehiculo veh USING (id_vehiculo)
            JOIN chofer ch USING (id_chofer)
            LEFT JOIN LATERAL (
                SELECT
                    SUM(d.galones) AS total_galones,
                    SUM(d.valor_transporte) AS valor_transporte,
                    ${resumenEntregas}
                FROM
                    detalle_viaje d LEFT JOIN producto_transportado p USING (id_producto_transportado)
                WHERE
                    d.id_viaje = v.id_viaje
            ) t ON true
    `;

const findAll = async (filtros, client = pool) => {
    const result = await client.query(
        `${consulta}
        WHERE ($1::date IS NULL OR v.fecha_inicio::date >= $1::date)
            AND ($2::date IS NULL OR v.fecha_inicio::date <= $2::date)
            AND ($3::integer IS NULL OR v.id_vehiculo=$3)
            AND ($4::integer IS NULL OR v.id_chofer=$4)
            AND ($5::text IS NULL OR v.estado=$5)
            AND (($6::integer IS NULL AND $7::integer IS NULL) OR EXISTS (
        SELECT 1 FROM detalle_viaje d
        WHERE d.id_viaje=v.id_viaje AND ($6::integer IS NULL OR d.id_gasolinera=$6)
            AND ($7::integer IS NULL OR d.id_terminal=$7)))
        ORDER BY v.fecha_inicio DESC,v.id_viaje DESC LIMIT $8 OFFSET $9`,
        [
            filtros.fecha_desde,
            filtros.fecha_hasta,
            filtros.id_vehiculo,
            filtros.id_chofer,
            filtros.estado,
            filtros.id_gasolinera,
            filtros.id_terminal,
            filtros.limit,
            filtros.offset
        ]
    );

    return result.rows;
};

const findById = async (id, client = pool) => {
    const result = await client.query(`${consulta} WHERE v.id_viaje=$1`, [id]);

    return result.rows[0] ?? null;
};

const findByIdForUpdate = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            *,
            instante_configuracion::text AS instante_configuracion,
            to_char(fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio
        FROM
            viaje
        WHERE
            id_viaje = $1
        FOR UPDATE
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const anular = async (client, id, motivo, conservarCostos = true, kilometrajeEfectivo = null) => {
    const result = await client.query(
        `
        UPDATE viaje
        SET
            estado = 'ANULADO',
            fecha_anulacion = CURRENT_TIMESTAMP,
            motivo_anulacion = $2,
            conservar_costos = $3,
            kilometraje_efectivo = $4,
            version = version + 1
        WHERE
            id_viaje = $1
        RETURNING
            *, fecha_inicio::text AS fecha_inicio
    `,
        [id, motivo, conservarCostos, kilometrajeEfectivo]
    );

    return result.rows[0] ?? null;
};

const create = async (client, data) => {
    const result = await client.query(
        `
        INSERT INTO
            viaje (id_vehiculo, id_chofer, fecha_inicio, instante_configuracion)
        VALUES
            ($1, $2, $3, $4::timestamp)
        RETURNING
            *,
            instante_configuracion::text AS instante_configuracion,
            to_char(fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio
    `,
        [data.id_vehiculo, data.id_chofer, data.fecha_inicio, data.instante_configuracion]
    );

    return result.rows[0] ?? null;
};

const getTotales = async (client, id) => {
    const result = await client.query(
        `
        SELECT
            SUM(d.galones)::text AS total_galones,
            SUM(d.valor_transporte)::text AS valor_transporte,
            ${resumenEntregas},
            (
                SELECT
                    SUM(kilometros)::text
                FROM
                    tramo_viaje
                WHERE
                    id_viaje = $1
            ) AS kilometros_recorridos
        FROM
            detalle_viaje d LEFT JOIN producto_transportado p USING (id_producto_transportado)
        WHERE
            d.id_viaje = $1
    `,
        [id]
    );

    return result.rows[0] ?? null;
};

const countRegistradosByChoferFecha = async (client, idChofer, fecha) => {
    const result = await client.query(
        `
        SELECT
            count(*)::int n
        FROM
            viaje
        WHERE
            id_chofer = $1
            AND fecha_inicio::date = $2
            AND (estado = 'REGISTRADO' OR conservar_costos)
    `,
        [idChofer, fecha]
    );

    return result.rows[0].n;
};

const update = async (client, id, data) => {
    const result = await client.query(
        `UPDATE viaje SET id_vehiculo=$2, id_chofer=$3, fecha_inicio=$4, instante_configuracion=$5::timestamp,
         version=version+1 WHERE id_viaje=$1 RETURNING id_viaje`,
        [id, data.id_vehiculo, data.id_chofer, data.fecha_inicio, data.instante_configuracion]
    );
    return result.rows[0] ?? null;
};

const hasGastos = async (client, id) => {
    const result = await client.query(`SELECT EXISTS(SELECT 1 FROM costo_resolucion WHERE id_viaje=$1) AS existe`, [id]);
    return result.rows[0].existe;
};

module.exports = {
    update,
    hasGastos,
    countRegistradosByChoferFecha,
    findAll,
    findById,
    findByIdForUpdate,
    anular,
    create,
    getTotales
};
