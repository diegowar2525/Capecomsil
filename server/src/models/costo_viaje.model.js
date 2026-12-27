const pool = require("../config/database");

const calcularGalones = (km, factor) => `round(${km} * ${factor}::numeric, 6)`;
const calcularImporte = (galones, precio) => `round(${galones} * ${precio}::numeric, 2)`;
const galonesRegistrados = calcularGalones('COALESCE($5::numeric,sum(kilometros))', '$3');

// El servicio selecciona la configuración vigente; NUMERIC conserva el redondeo monetario.
const createCombustible = async (client, idViaje, config, kilometraje = null) => {
    await client.query(
        `
        INSERT INTO
            costo_viaje (
                id_viaje,
                tipo_costo,
                valor,
                descripcion,
                id_configuracion_combustible,
                kilometros_aplicados,
                consumo_galones_km_aplicado,
                precio_por_galon_aplicado,
                galones_estimados
            )
        SELECT
            $1,
            'COMBUSTIBLE',
            ${calcularImporte(galonesRegistrados, '$4')},
            'Combustible estimado del recorrido',
            $2,
            COALESCE($5::numeric,sum(kilometros)),
            $3,
            $4,
            ${galonesRegistrados}
        FROM
            tramo_viaje
        WHERE
            id_viaje = $1
    `,
        [
            idViaje,
            config.id_configuracion_combustible,
            config.consumo_galones_km,
            config.precio_por_galon,
            kilometraje
        ]
    );
};

const estimarRecorrido = async (client, tramos, instante, idViaje, conservarPeajes, config, viaticos) => {
    const { rows: [estimacion] } = await client.query(`
        WITH recorrido AS (
            SELECT COALESCE(anterior.kilometros, t.kilometros) km,
                CASE WHEN $4 AND anterior.id_tramo_viaje IS NOT NULL
                    THEN anterior.peaje_aplicado ELSE p.importe END peaje
            FROM unnest($1::int[]) WITH ORDINALITY AS seleccionado(id_trayecto, orden)
            JOIN trayecto t USING (id_trayecto)
            LEFT JOIN tramo_viaje anterior ON anterior.id_viaje = $3
                AND anterior.id_trayecto = t.id_trayecto AND anterior.orden = seleccionado.orden
            LEFT JOIN configuracion_peaje_trayecto p ON p.id_trayecto = t.id_trayecto
                AND p.reemplazada_en IS NULL
                AND tsrange(p.vigente_desde, p.vigente_hasta, '[)') @> $2::timestamp
            WHERE t.estado OR anterior.id_tramo_viaje IS NOT NULL
        ), calculo AS (
            SELECT count(*)::int AS tramos, sum(km) kilometros,
                ${calcularGalones('sum(km)', '$5')} galones_estimados,
                CASE WHEN count(peaje) = count(*) THEN sum(peaje) END peajes
            FROM recorrido
        ), costos AS (
            SELECT *, ${calcularImporte('galones_estimados', '$6')} combustible FROM calculo
        )
        SELECT *, $7::numeric AS viaticos, combustible + peajes + $7::numeric AS total FROM costos
    `, [tramos, instante, idViaje, conservarPeajes, config?.consumo_galones_km, config?.precio_por_galon, viaticos]);
    return estimacion;
};

const createPeaje = async (client, idViaje, conservarCero = false) => {
    await client.query(
        `
        INSERT INTO
            costo_viaje (id_viaje, tipo_costo, valor, descripcion)
        SELECT
            $1,
            'PEAJE',
            sum(peaje_aplicado),
            'Peajes del recorrido'
        FROM
            tramo_viaje
        WHERE
            id_viaje = $1
        HAVING sum(peaje_aplicado) > 0
            OR $2::boolean
            OR current_setting('capecomsil.carga_historica',true) = 'on'
            OR EXISTS (SELECT 1 FROM costo_resolucion WHERE id_viaje = $1)
    `,
        [idViaje, conservarCero]
    );
};

const removeViaticosDeViajesAnulados = async (client, idViaticoChofer) => {
    await client.query(
        `
        DELETE FROM costo_viaje c USING viaje v
        WHERE
            c.id_viaje = v.id_viaje
            AND c.id_viatico_chofer = $1
            AND v.estado = 'ANULADO' AND NOT v.conservar_costos
    `,
        [idViaticoChofer]
    );
};

// Reparte centavos en SQL usando el importe histórico del viático diario.
const asignarViaticoDiario = async (client, idChofer, fecha, diario, cantidadViajes) => {
    await client.query(
        `
        INSERT INTO
            costo_viaje (id_viaje, tipo_costo, valor, descripcion, id_viatico_chofer)
        SELECT
            id_viaje,
            'VIATICO',
            (
                div($3::numeric * 100, $4::int) + CASE
                    WHEN posicion <= mod($3::numeric * 100, $4::int) THEN 1
                    ELSE 0
                END
            ) / 100,
            'Asignación del viático diario',
            $5
        FROM
            (
                SELECT
                    id_viaje,
                    row_number() OVER (
                        ORDER BY
                            id_viaje
                    ) posicion
                FROM
                    viaje
                WHERE
                    id_chofer = $1
                    AND fecha_inicio::date = $2
                    AND (estado = 'REGISTRADO' OR conservar_costos)
            ) v
        ON CONFLICT (id_viaje, tipo_costo) DO UPDATE
        SET
            valor = EXCLUDED.valor
    `,
        [
            idChofer,
            fecha,
            diario.importe_diario_aplicado,
            cantidadViajes,
            diario.id_viatico_chofer
        ]
    );
};

const findByViaje = async (id, client = pool) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            costo_viaje
        WHERE
            id_viaje = $1
        ORDER BY
            id_costo
    `,
        [id]
    );

    return result.rows;
};

const removeByViaje = async (client, id) => {
    const result = await client.query(`DELETE FROM costo_viaje WHERE id_viaje=$1 RETURNING id_costo`, [id]);
    return result.rows;
};

module.exports = {
    estimarRecorrido,
    removeByViaje,
    createCombustible,
    createPeaje,
    removeViaticosDeViajesAnulados,
    asignarViaticoDiario,
    findByViaje
};
