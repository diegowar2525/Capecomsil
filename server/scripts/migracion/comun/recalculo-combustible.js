const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const validarPeriodo = (periodo) => {
    assert(/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo ?? ''), 'Indique --periodo AAAA-MM');
    return periodo + '-01';
};

const huella = (plan) => crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex');

const preparar = async (client, periodo, validarRecorrido) => {
    const desde = validarPeriodo(periodo);
    const { rows: [base] } = await client.query('SELECT current_database() AS nombre');
    const { rows: viajes } = await client.query(`
        SELECT v.id_viaje, v.fecha_inicio::text, v.estado, v.version,
            ve.placa, v.kilometraje_efectivo, v.instante_configuracion::text,
            EXISTS (SELECT 1 FROM costo_viaje c WHERE c.id_viaje=v.id_viaje AND c.tipo_costo='COMBUSTIBLE') AS existente
        FROM viaje v JOIN vehiculo ve USING (id_vehiculo)
        WHERE v.fecha_inicio >= $1::date AND v.fecha_inicio < $1::date + interval '1 month'
        ORDER BY v.id_viaje`, [desde]);
    const plan = { base: base.nombre, periodo, existentes: [], anulados: [], pendientes: [], candidatos: [] };
    for (const v of viajes) {
        if (v.existente) { plan.existentes.push(v.id_viaje); continue; }
        if (v.estado !== 'REGISTRADO') { plan.anulados.push(v.id_viaje); continue; }
        const omitir = (motivo) => plan.pendientes.push({ id_viaje: v.id_viaje, motivo });
        const { rows: tramos } = await client.query(`
            SELECT t.orden,t.id_trayecto,t.kilometros::text,
                r.id_terminal_origen,r.id_gasolinera_origen,r.id_terminal_destino,r.id_gasolinera_destino
            FROM tramo_viaje t JOIN trayecto r USING (id_trayecto)
            WHERE t.id_viaje=$1 ORDER BY t.orden`, [v.id_viaje]);
        const { rows: detalles } = await client.query(
            'SELECT id_terminal,id_gasolinera FROM detalle_viaje WHERE id_viaje=$1 ORDER BY id_detalle_viaje', [v.id_viaje]);
        if (!tramos.length || !detalles.length || tramos.some(t => !(Number(t.kilometros)>0) || !Number.isFinite(Number(t.kilometros)))) {
            omitir('Recorrido o entregas incompletos'); continue;
        }
        try { validarRecorrido(tramos, detalles); }
        catch (e) { omitir(e.message); continue; }
        // No inferir una vigencia si un viaje legado carece de instante y existen varias configuraciones en ese día.
        const { rows: configs } = await client.query(`
            SELECT id_configuracion_combustible,consumo_galones_km::text,precio_por_galon::text
            FROM configuracion_combustible
            WHERE reemplazada_en IS NULL AND CASE WHEN $1::timestamp IS NOT NULL THEN
                tsrange(vigente_desde,vigente_hasta,'[)') @> $1::timestamp
            ELSE tsrange(vigente_desde,vigente_hasta,'[)') && tsrange($2::date::timestamp,($2::date+1)::timestamp,'[)') END
            ORDER BY id_configuracion_combustible FOR SHARE`, [v.instante_configuracion, v.fecha_inicio]);
        if (configs.length !== 1) { omitir('Vigencia de combustible ausente o ambigua'); continue; }
        const config = configs[0];
        const { rows: [calculo] } = await client.query(`
            SELECT sum(kilometros)::text AS kilometros,
                round(sum(kilometros)*$2::numeric,6)::text AS galones,
                round(round(sum(kilometros)*$2::numeric,6)*$3::numeric,2)::text AS valor
            FROM tramo_viaje WHERE id_viaje=$1`, [v.id_viaje, config.consumo_galones_km, config.precio_por_galon]);
        plan.candidatos.push({ ...v, tramos, detalles, config, ...calculo });
    }
    return plan;
};

const ejecutar = async (client, { periodo, aprobar, validarRecorrido, crearCombustible }) => {
    await client.query('BEGIN');
    try {
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        // El bloqueo de tabla evita cambios concurrentes incluso desde SQL directo.
        await client.query('LOCK TABLE viaje, tramo_viaje, detalle_viaje, trayecto, configuracion_combustible, costo_viaje IN SHARE ROW EXCLUSIVE MODE');
        const plan = await preparar(client, periodo, validarRecorrido);
        const hash = huella(plan);
        let insertados = 0;
        if (aprobar) {
            assert.equal(aprobar, hash, 'El plan cambió: vuelva a simular y revise los recorridos');
            for (const v of plan.candidatos) {
                await crearCombustible(client, v.id_viaje, v.config);
                const { rows } = await client.query("SELECT valor::text,kilometros_aplicados::text,galones_estimados::text FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'", [v.id_viaje]);
                assert.equal(rows.length,1);
                for (const [real, esperado] of [['valor','valor'],['kilometros_aplicados','kilometros'],['galones_estimados','galones']]) assert.equal(Number(rows[0][real]),Number(v[esperado]));
                insertados++;
            }
        }
        await client.query(aprobar ? 'COMMIT' : 'ROLLBACK');
        return { ...plan, huella:hash, modo:aprobar?'APLICADO':'SIMULACION', insertados };
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    }
};

module.exports = { validarPeriodo, huella, preparar, ejecutar };
