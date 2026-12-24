const viaticos = require('../src/models/viatico_chofer.model');

const inicio = '2026-12-01 00:00:00';

async function ajustar(client, aplicar = false) {
    await client.query('BEGIN');
    try {
        // Serializar el ajuste con el registro de viajes y la resolución de costos.
        await client.query(`LOCK TABLE viaje, detalle_viaje, viatico_chofer, costo_viaje,
            costo_resolucion, politica_viatico_ruta, configuracion_viatico_trayecto
            IN SHARE ROW EXCLUSIVE MODE NOWAIT`);
        const { rows: [politica] } = await client.query(
            'SELECT vigente_desde::text AS desde FROM politica_viatico_ruta WHERE id'
        );
        if (!politica || politica.desde < inicio || politica.desde >= '2027-01-01') {
            throw new Error('La vigencia actual no corresponde al ajuste de diciembre de 2026.');
        }
        const { rowCount: vigencias } = await client.query(`
            INSERT INTO configuracion_viatico_trayecto
                (id_trayecto, importe, vigente_desde, vigente_hasta)
            SELECT c.id_trayecto, c.importe, $1::timestamp, c.vigente_desde
            FROM configuracion_viatico_trayecto c
            WHERE c.vigente_desde = $2::timestamp AND c.vigente_desde > $1::timestamp
              AND NOT EXISTS (
                  SELECT 1 FROM configuracion_viatico_trayecto anterior
                  WHERE anterior.id_trayecto = c.id_trayecto
                    AND anterior.vigente_desde < c.vigente_desde
              )
        `, [inicio, politica.desde]);
        await client.query('UPDATE politica_viatico_ruta SET vigente_desde = $1 WHERE id', [inicio]);

        const { rows: diarios } = await client.query(`
            SELECT v.id_viatico_chofer, v.id_chofer, v.fecha::text, v.total, ch.nombre,
                   EXISTS (SELECT FROM costo_resolucion r
                           WHERE r.id_viatico_chofer = v.id_viatico_chofer) AS con_resolucion
            FROM viatico_chofer v JOIN chofer ch USING (id_chofer)
            WHERE v.fecha BETWEEN $1::date AND $2::date
              AND v.id_configuracion_viatico IS NOT NULL AND v.total > 0
            ORDER BY v.fecha, ch.nombre
        `, [inicio, politica.desde]);
        const cambios = [];
        for (const diario of diarios) {
            if (diario.id_viatico_chofer === 2937 && diario.nombre === 'ORTEGA' && diario.fecha === '2026-12-01') {
                cambios.push({ ...diario, conservado: true, motivo: 'Tarifa de Manta a Jipijapa por confirmar' });
                continue;
            }
            const viajes = await viaticos.viajesParaViatico(client, diario.id_chofer, diario.fecha);
            const asignaciones = viaticos.asignacionesPorRuta(viajes, false);
            if (diario.con_resolucion || asignaciones === null) {
                cambios.push({ ...diario, conservado: true });
                continue;
            }
            await client.query(`
                UPDATE viatico_chofer
                SET id_configuracion_viatico = NULL, importe_diario_aplicado = NULL
                WHERE id_viatico_chofer = $1
            `, [diario.id_viatico_chofer]);
            await viaticos.aplicarPorRuta(client, diario.id_chofer, diario.fecha, diario, asignaciones);
            const resultado = await viaticos.findByChoferFecha(client, diario.id_chofer, diario.fecha);
            cambios.push({ ...diario, nuevo: resultado?.total ?? '0.00',
                asignaciones: asignaciones.map(({ id_viaje, importe }) => ({ id_viaje, importe })) });
        }
        await client.query('SET CONSTRAINTS ALL IMMEDIATE');
        await client.query(aplicar ? 'COMMIT' : 'ROLLBACK');
        return { vigencia_anterior: politica.desde, vigencias, cambios };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

async function main() {
    const pool = require('../src/config/database');
    try {
        const client = await pool.connect();
        try {
            console.log(JSON.stringify(await ajustar(client, process.argv.includes('--aplicar')), null, 2));
        } finally {
            client.release();
        }
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { ajustar };
