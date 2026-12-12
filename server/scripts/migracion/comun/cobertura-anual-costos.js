const assert = require('node:assert/strict');
const { lock } = require('../../../src/utils/transaction.lock');
const { instantanea, conservar } = require('./motor');

function huecos(filas, inicio, fin) {
    let cursor = inicio;
    let anterior;
    const result = [];
    for (const fila of filas) {
        const desde = fila.desde < inicio ? inicio : fila.desde;
        if (cursor < desde) result.push({ desde: cursor, hasta: desde, importe: (anterior ?? fila).importe });
        cursor = !fila.hasta || fila.hasta > fin ? fin : fila.hasta;
        anterior = fila;
    }
    if (cursor < fin && anterior) result.push({ desde: cursor, hasta: fin, importe: anterior.importe });
    return result;
}

async function dejarUltimasVigenciasAbiertas(client, inicio, fin) {
    const configuraciones = [
        ['configuracion_viatico', 'importe_diario', null],
        ['configuracion_peaje_trayecto', 'importe', 'id_trayecto'],
        ['configuracion_viatico_trayecto', 'importe', 'id_trayecto'],
        ['modalidad_tarifa_gasolinera', 'modalidad', 'id_gasolinera'],
        ['configuracion_remuneracion', 'importe_diario, adicional_dia_especial', null]
    ];
    const cambios = {};
    for (const [tabla, valor, ambito] of configuraciones) {
        const mismoAmbito = ambito ? `AND siguiente.${ambito} = actual.${ambito}` : '';
        const columnas = ambito ? `${ambito}, ${valor}` : valor;
        // La continuación tiene su propia fila para mantener las huellas de los lotes.
        const { rowCount } = await client.query(`
            INSERT INTO ${tabla} (${columnas}, vigente_desde)
            SELECT ${columnas}, actual.vigente_hasta FROM ${tabla} actual
            WHERE actual.vigente_hasta IS NOT NULL
              AND tsrange(actual.vigente_desde,actual.vigente_hasta,'[)') && tsrange($1,$2,'[)')
              AND NOT EXISTS (
                SELECT 1 FROM ${tabla} siguiente
                WHERE siguiente.vigente_desde > actual.vigente_desde ${mismoAmbito}
              )
        `, [inicio, fin]);
        cambios[tabla] = rowCount;
    }
    return cambios;
}

async function completarCoberturaAnual(client, anio, { simular = false, indefinida = false } = {}) {
    assert.match(String(anio), /^[1-9][0-9]{3}$/, 'Indique el año con cuatro dígitos');
    const inicio = `${anio}-01-01 00:00:00`;
    const fin = `${Number(anio) + 1}-01-01 00:00:00`;
    const observacion = 'Cobertura anual autorizada en el cierre de la migración histórica';
    await client.query('BEGIN');
    try {
        await lock(client);
        const antes = await instantanea(client);
        const viaticos = (await client.query(`SELECT vigente_desde::text desde,vigente_hasta::text hasta,importe_diario::text importe
            FROM configuracion_viatico WHERE tsrange(vigente_desde,vigente_hasta,'[)') && tsrange($1,$2,'[)')
            ORDER BY vigente_desde`, [inicio, fin])).rows;
        assert(viaticos.length, 'No existe un viático de referencia para el año');
        const filasPeaje = (await client.query(`SELECT p.id_trayecto,t.nombre,p.vigente_desde::text desde,p.vigente_hasta::text hasta,p.importe::text
            FROM configuracion_peaje_trayecto p JOIN trayecto t USING (id_trayecto)
            WHERE tsrange(p.vigente_desde,p.vigente_hasta,'[)') && tsrange($1,$2,'[)')
            ORDER BY p.id_trayecto,p.vigente_desde`, [inicio, fin])).rows;
        assert(filasPeaje.length, 'No existen peajes de referencia para el año');
        const vigenciasViatico = huecos(viaticos, inicio, fin);
        for (const r of vigenciasViatico) {
            await client.query(`INSERT INTO configuracion_viatico(importe_diario,vigente_desde,vigente_hasta,observacion)
                VALUES($1,$2,$3,$4)`, [r.importe, r.desde, r.hasta, observacion]);
        }
        const porTrayecto = Map.groupBy(filasPeaje, r => r.id_trayecto);
        const vigenciasPeaje = [], diferencias = [];
        for (const [id, filas] of porTrayecto) {
            const nombre = filas[0].nombre;
            const importes = [...new Set(filas.map(r => r.importe))];
            if (importes.length > 1) diferencias.push({ id_trayecto: id, nombre, importes });
            for (const r of huecos(filas, inicio, fin)) {
                await client.query(`INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,vigente_desde,vigente_hasta,observacion)
                    VALUES($1,$2,$3,$4,$5)`, [id, r.importe, r.desde, r.hasta, observacion]);
                vigenciasPeaje.push({ id_trayecto: id, nombre, ...r });
            }
        }
        const { rows: [cobertura] } = await client.query(`SELECT
            (SELECT range_agg(tsrange(vigente_desde,vigente_hasta,'[)')) @> tsrange($1,$2,'[)')
                FROM configuracion_viatico) viatico,
            (SELECT count(*)::int FROM (
                SELECT id_trayecto FROM configuracion_peaje_trayecto WHERE id_trayecto=ANY($3::integer[]) GROUP BY id_trayecto
                HAVING range_agg(tsrange(vigente_desde,vigente_hasta,'[)')) @> tsrange($1,$2,'[)')
            ) cubiertos) peajes`, [inicio, fin, [...porTrayecto.keys()]]);
        assert(cobertura.viatico && cobertura.peajes === porTrayecto.size, 'Quedaron intervalos anuales sin cobertura');
        const vigenciasModalidad = [];
        const vigenciasRemuneracion = [];
        if (indefinida) {
            const { rows } = await client.query(`
                SELECT id_gasolinera, modalidad AS importe, vigente_desde::text desde, vigente_hasta::text hasta
                FROM modalidad_tarifa_gasolinera
                WHERE tsrange(vigente_desde,vigente_hasta,'[)') && tsrange($1,$2,'[)')
                ORDER BY id_gasolinera,vigente_desde
            `, [inicio, fin]);
            for (const [id, filas] of Map.groupBy(rows, r => r.id_gasolinera)) {
                for (const { desde, hasta, importe: modalidad } of huecos(filas, inicio, fin)) {
                    await client.query(`INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,vigente_desde,vigente_hasta)
                        VALUES($1,$2,$3,$4)`, [id, modalidad, desde, hasta]);
                    vigenciasModalidad.push({ id_gasolinera: id, modalidad, desde, hasta });
                }
            }
            const remuneraciones = (await client.query(`
                SELECT jsonb_build_object('diario',importe_diario::text,'adicional',adicional_dia_especial::text) importe,
                    vigente_desde::text desde, vigente_hasta::text hasta
                FROM configuracion_remuneracion
                WHERE tsrange(vigente_desde,vigente_hasta,'[)') && tsrange($1,$2,'[)')
                ORDER BY vigente_desde
            `, [inicio, fin])).rows;
            for (const r of huecos(remuneraciones, inicio, fin)) {
                await client.query(`INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,vigente_desde,vigente_hasta)
                    VALUES($1,$2,$3,$4)`, [r.importe.diario, r.importe.adicional, r.desde, r.hasta]);
                vigenciasRemuneracion.push(r);
            }
        }
        const vigenciasAbiertas = indefinida ? await dejarUltimasVigenciasAbiertas(client, inicio, fin) : undefined;
        conservar(antes, await instantanea(client));
        await client.query(simular ? 'ROLLBACK' : 'COMMIT');
        return { anio, inicio, fin_exclusivo: fin, simulacion: simular, trayectos: porTrayecto.size,
            vigencias_viatico: vigenciasViatico, vigencias_peaje: vigenciasPeaje, diferencias_historicas_peaje: diferencias,
            ...(indefinida ? { vigencias_modalidad: vigenciasModalidad, vigencias_remuneracion: vigenciasRemuneracion,
                vigencias_abiertas: vigenciasAbiertas } : {}) };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

module.exports = { completarCoberturaAnual };
