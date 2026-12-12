const assert = require('node:assert/strict');
const model = require('../../../src/models/costos_operativos.model');
const { lock } = require('../../../src/utils/transaction.lock');
const { periodo } = require('./paquete');

const motivo = 'Cierre de migración autorizado. Sin desembolso real documentado; se conserva el estimado original.';

async function cerrarCostos(c, { desde, hasta, simular = false }) {
    const inicio = periodo(desde).inicio;
    const fin = periodo(hasta).fin;
    assert(inicio <= fin, 'Rango de cierre de costos inválido');
    await c.query('BEGIN');
    try {
        await lock(c);
        const { legado, mensual } = (await c.query(`SELECT to_regclass('importacion_origen') IS NOT NULL legado,
            to_regclass('migracion_mensual_origen') IS NOT NULL mensual`)).rows[0];
        const fuentes = [
            ...(legado ? ['SELECT tabla,id_destino FROM importacion_origen'] : []),
            ...(mensual ? ['SELECT tabla,id_destino FROM migracion_mensual_origen'] : [])
        ];
        assert(fuentes.length, 'La base no contiene trazabilidad de importación histórica');
        const { rows: origenes } = await c.query(`SELECT DISTINCT tabla,id_destino
            FROM (${fuentes.join(' UNION ALL ')}) importados WHERE tabla IN ('viaje','viatico_chofer')`);
        const importados = new Set(origenes.map(r => `${r.tabla}:${r.id_destino}`));
        const pendientes = await model.listar({ desde: inicio, hasta: fin, situacion: 'PENDIENTE_RESOLVER' }, c);
        const costos = pendientes.filter(r =>
            (r.concepto === 'PEAJE' && importados.has(`viaje:${r.id_viaje}`)) ||
            (r.concepto === 'VIATICO' && importados.has(`viatico_chofer:${r.id_viatico_chofer}`)));
        const { rowCount } = await c.query(`INSERT INTO costo_resolucion
            (id_viaje,id_viatico_chofer,estimado,importe_real,motivo,historico)
            SELECT id_viaje,id_viatico_chofer,estimado,0,$2,true
            FROM jsonb_to_recordset($1::jsonb) AS x(id_viaje integer,id_viatico_chofer integer,estimado numeric)`,
        [JSON.stringify(costos), motivo]);
        assert.equal(rowCount, costos.length);
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
        await c.query(simular ? 'ROLLBACK' : 'COMMIT');
        return {
            desde, hasta, simulacion: simular, cantidad: rowCount,
            peajes: costos.filter(r => r.concepto === 'PEAJE').length,
            viaticos: costos.filter(r => r.concepto === 'VIATICO').length,
            costos: costos.map(({ clave, fecha, estimado }) => ({ clave, fecha, estimado }))
        };
    } catch (error) {
        await c.query('ROLLBACK');
        throw error;
    }
}

module.exports = { cerrarCostos };
