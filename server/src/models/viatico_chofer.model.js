const findByChoferFecha = async (client, idChofer, fecha, forUpdate = false) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            viatico_chofer
        WHERE
            id_chofer = $1
            AND fecha = $2
        ${forUpdate ? 'FOR UPDATE' : ''}
    `,
        [idChofer, fecha]
    );

    return result.rows[0] ?? null;
};

const create = async (client, idChofer, fecha, config) => {
    const result = await client.query(
        `
        INSERT INTO
            viatico_chofer (id_chofer, id_configuracion_viatico, fecha, importe_diario_aplicado, total)
        VALUES
            ($1, $2, $3, $4, $4)
        RETURNING
            *
    `,
        [idChofer, config.id_configuracion_viatico, fecha, config.importe_diario]
    );

    return result.rows[0] ?? null;
};

const updateTotalPorViajes = async (client, idViaticoChofer, cantidadViajes) => {
    await client.query(
        `
        UPDATE viatico_chofer
        SET
            total = CASE
                WHEN $2::int > 0 THEN importe_diario_aplicado
                ELSE 0
            END
        WHERE
            id_viatico_chofer = $1
    `,
        [idViaticoChofer, cantidadViajes]
    );
};

const viajesParaViatico = async (client, idChofer, fecha, propuesta = null, revision = null) => {
    const { rows } = await client.query(`
        WITH viajes AS (
            SELECT v.id_viaje, v.instante_configuracion, false AS propuesto
            FROM viaje v
            WHERE v.id_chofer = $1 AND v.fecha_inicio = $2
              AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
              AND v.id_viaje IS DISTINCT FROM $3::int
            UNION ALL
            SELECT $3::int, $4::timestamp, true WHERE $4::timestamp IS NOT NULL
        ), entregas AS (
            SELECT d.id_viaje, false AS propuesto, d.id_terminal, d.id_gasolinera
            FROM viajes v JOIN detalle_viaje d USING(id_viaje) WHERE NOT v.propuesto
            UNION ALL
            SELECT $3::int, true, t.id_terminal_origen, g.id_gasolinera
            FROM (
                SELECT t.id_terminal_origen FROM unnest($5::int[]) WITH ORDINALITY AS u(id_trayecto,orden)
                JOIN trayecto t USING(id_trayecto)
                WHERE t.id_terminal_origen IS NOT NULL AND t.id_gasolinera_destino IS NOT NULL
                ORDER BY u.orden LIMIT 1
            ) t CROSS JOIN unnest($6::int[]) AS g(id_gasolinera)
        ), configuraciones AS (
            SELECT id_configuracion_viatico_trayecto AS id, id_trayecto, importe, vigente_desde, vigente_hasta
            FROM configuracion_viatico_trayecto WHERE reemplazada_en IS NULL AND id_trayecto IS DISTINCT FROM $7::int
            UNION ALL
            SELECT id, $7, importe, desde, hasta
            FROM jsonb_to_recordset($8::jsonb) AS c(id int, importe numeric, desde timestamp, hasta timestamp)
        )
        SELECT v.id_viaje, v.propuesto, v.instante_configuracion::text,
            v.instante_configuracion >= p.vigente_desde AS por_ruta,
            tarifa.id_configuracion_viatico_trayecto, tarifa.importe,
            conservado.id_viaje IS NOT NULL AS preservado, aplicado.valor AS importe_preservado,
            aplicado.id_configuracion_viatico_trayecto AS configuracion_preservada,
            (SELECT bool_and(
                (upper(btrim(o.nombre)) = 'LA TRONCAL' AND upper(btrim(g.nombre)) IN
                    ('MECHITA','KM. 48','ROCIO','ROCÍO','RIO VERDE','RÍO VERDE','SAN JACINTO','CECILIA'))
                OR (upper(btrim(o.nombre)) = 'PASCUALES' AND upper(btrim(g.nombre)) IN
                    ('GUAYACANES','1PETRILLO','PERIMETRAL')))
             FROM entregas d JOIN terminal o USING(id_terminal) JOIN gasolinera g USING(id_gasolinera)
             WHERE d.propuesto = v.propuesto AND d.id_viaje IS NOT DISTINCT FROM v.id_viaje) AS corto
        FROM viajes v CROSS JOIN politica_viatico_ruta p
        LEFT JOIN viatico_trayecto_preservado conservado ON $7::int IS NULL
            AND conservado.id_viaje=v.id_viaje AND conservado.id_chofer=$1 AND conservado.fecha=$2::date
        LEFT JOIN costo_viaje aplicado ON aplicado.id_viaje=conservado.id_viaje AND aplicado.tipo_costo='VIATICO'
        LEFT JOIN LATERAL (
            SELECT c.id AS id_configuracion_viatico_trayecto, c.importe
            FROM entregas d JOIN trayecto t ON t.id_terminal_origen = d.id_terminal
                AND t.id_gasolinera_destino = d.id_gasolinera
            JOIN configuraciones c USING(id_trayecto)
            WHERE d.propuesto = v.propuesto AND d.id_viaje IS NOT DISTINCT FROM v.id_viaje
                AND v.instante_configuracion >= p.vigente_desde AND c.importe > 0
                AND tsrange(c.vigente_desde,c.vigente_hasta,'[)') @> v.instante_configuracion
            ORDER BY c.importe DESC, c.id
            LIMIT 1
        ) tarifa ON true
        WHERE current_setting('capecomsil.carga_historica',true) IS DISTINCT FROM 'on'
        ORDER BY v.instante_configuracion NULLS FIRST, v.id_viaje NULLS LAST
    `, [idChofer, fecha, propuesta?.idViaje, propuesta?.instante, propuesta?.tramos, propuesta?.gasolineras,
        revision?.idTrayecto, JSON.stringify(revision?.vigencias ?? [])]);
    return rows;
};

const asignacionesPorRuta = (rows, continuarPorRuta) => {
    if (!continuarPorRuta && (!rows.length || rows.some(v => !v.por_ruta))) return null;
    const viajesNuevos = rows.filter(v => v.por_ruta);
    const preservados = viajesNuevos.filter(v => v.preservado && v.importe_preservado != null)
        .map(v => ({ ...v, importe: v.importe_preservado, id_configuracion_viatico_trayecto: v.configuracion_preservada }));
    const programados = viajesNuevos.filter(v => !v.preservado && v.id_configuracion_viatico_trayecto);
    if (preservados.length || programados.length) return [...preservados, ...programados];
    const segundoCorto = viajesNuevos.filter(v => v.corto)[1];
    return segundoCorto && !segundoCorto.preservado ? [{ ...segundoCorto, importe: '5.00' }] : [];
};

const aplicarPorRuta = async (client, idChofer, fecha, diario, asignaciones) => {
    if (!diario && !asignaciones.length) return;
    if (!diario) {
        const { rows } = await client.query(`
            INSERT INTO viatico_chofer (id_chofer,fecha,total)
            VALUES ($1,$2,(SELECT sum(importe) FROM jsonb_to_recordset($3::jsonb) AS a(importe numeric)))
            RETURNING id_viatico_chofer
        `, [idChofer, fecha, JSON.stringify(asignaciones)]);
        diario = rows[0];
    }
    const id = diario.id_viatico_chofer;
    await client.query(`
        DELETE FROM costo_viaje WHERE id_viatico_chofer = $1 AND NOT (id_viaje = ANY($2::int[]))
    `, [id, asignaciones.map(a => a.id_viaje)]);
    if (asignaciones.length) {
        await client.query(`
            INSERT INTO costo_viaje (id_viaje,tipo_costo,valor,descripcion,id_viatico_chofer,id_configuracion_viatico_trayecto)
            SELECT id_viaje,'VIATICO',importe,
                CASE WHEN id_configuracion_viatico_trayecto IS NULL THEN 'Viático por segundo viaje corto'
                    ELSE 'Viático programado del viaje' END,
                $1,id_configuracion_viatico_trayecto
            FROM jsonb_to_recordset($2::jsonb) AS a(id_viaje int,importe numeric,id_configuracion_viatico_trayecto int)
            ON CONFLICT (id_viaje,tipo_costo) DO UPDATE SET valor=EXCLUDED.valor, descripcion=EXCLUDED.descripcion,
                id_viatico_chofer=EXCLUDED.id_viatico_chofer,
                id_configuracion_viatico_trayecto=EXCLUDED.id_configuracion_viatico_trayecto
        `, [id, JSON.stringify(asignaciones)]);
    } else {
        await client.query(`
            DELETE FROM viatico_chofer v WHERE id_viatico_chofer = $1 AND NOT EXISTS (
                SELECT 1 FROM costo_resolucion r WHERE r.id_viatico_chofer = v.id_viatico_chofer
            )
        `, [id]);
    }
    await client.query(`
        UPDATE viatico_chofer SET total = (
            SELECT COALESCE(sum(valor),0) FROM costo_viaje WHERE id_viatico_chofer = $1
        ) WHERE id_viatico_chofer = $1
    `, [id]);
};

module.exports = {
    findByChoferFecha,
    create,
    updateTotalPorViajes,
    viajesParaViatico,
    asignacionesPorRuta,
    aplicarPorRuta
};
