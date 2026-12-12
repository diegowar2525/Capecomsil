const findByChoferFechaForUpdate = async (client, idChofer, fecha) => {
    const result = await client.query(
        `
        SELECT
            *
        FROM
            viatico_chofer
        WHERE
            id_chofer = $1
            AND fecha = $2
        FOR UPDATE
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

const calcularPorRuta = async (client, idChofer, fecha, continuarPorRuta) => {
    const { rows } = await client.query(`
        WITH viajes AS (
            SELECT v.id_viaje, v.instante_configuracion, v.instante_configuracion >= p.vigente_desde AS por_ruta
            FROM viaje v CROSS JOIN politica_viatico_ruta p
            WHERE v.id_chofer = $1 AND v.fecha_inicio = $2
              AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
        )
        SELECT v.*, tarifa.id_configuracion_viatico_trayecto, tarifa.importe,
            (SELECT bool_and(upper(o.nombre) = 'LA TRONCAL' AND upper(g.nombre) IN
                ('MECHITA','KM. 48','ROCIO','ROCÍO','RIO VERDE','RÍO VERDE','SAN JACINTO','CECILIA'))
             FROM detalle_viaje d JOIN terminal o USING(id_terminal) JOIN gasolinera g USING(id_gasolinera)
             WHERE d.id_viaje = v.id_viaje) AS corto
        FROM viajes v
        LEFT JOIN LATERAL (
            SELECT c.id_configuracion_viatico_trayecto, c.importe
            FROM detalle_viaje d JOIN trayecto t ON t.id_terminal_origen = d.id_terminal
                AND t.id_gasolinera_destino = d.id_gasolinera
            JOIN configuracion_viatico_trayecto c USING(id_trayecto)
            WHERE d.id_viaje = v.id_viaje AND v.por_ruta AND c.importe > 0
                AND tsrange(c.vigente_desde,c.vigente_hasta,'[)') @> v.instante_configuracion
            ORDER BY c.importe DESC, c.id_configuracion_viatico_trayecto
            LIMIT 1
        ) tarifa ON true
        WHERE current_setting('capecomsil.carga_historica',true) IS DISTINCT FROM 'on'
        ORDER BY v.instante_configuracion NULLS FIRST, v.id_viaje
    `, [idChofer, fecha]);
    if (!continuarPorRuta && (!rows.length || rows.some(v => !v.por_ruta))) return null;
    const viajesNuevos = rows.filter(v => v.por_ruta);
    const programados = viajesNuevos.filter(v => v.id_configuracion_viatico_trayecto);
    if (programados.length) return programados;
    const segundoCorto = viajesNuevos.filter(v => v.corto)[1];
    return segundoCorto ? [{ ...segundoCorto, importe: '5.00' }] : [];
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
    findByChoferFechaForUpdate,
    create,
    updateTotalPorViajes,
    calcularPorRuta,
    aplicarPorRuta
};
