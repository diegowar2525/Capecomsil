const test = require('node:test');
const assert = require('node:assert/strict');

const pool = require('../src/config/database');
const model = require('../src/models/costos_operativos.model');
const service = require('../src/services/costos_operativos.service');

function prepararDoubles({ fechaPendiente = '2026-12-01', choferPendiente = 9 } = {}) {
    const queries = [];
    const inserts = [];
    const originalConnect = pool.connect;
    const originalBuscar = model.buscar;
    const client = {
        async query(sql, params = []) {
            const text = String(sql).trim();
            queries.push({ sql: text, params });
            if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rowCount: null, rows: [] };
            if (text.includes('SELECT 1 FROM costo_resolucion')) return { rowCount: 1, rows: [{ '?column?': 1 }] };
            if (text.includes('SELECT numero, fecha::text FROM recibo_mechita')) {
                return { rowCount: 1, rows: [{ numero: '2455', fecha: '2026-12-01' }] };
            }
            if (text.startsWith('INSERT INTO costo_resolucion')) {
                inserts.push(params);
                return { rowCount: 1, rows: [] };
            }
            return { rowCount: 0, rows: [] };
        },
        release() {}
    };
    pool.connect = async () => client;
    model.buscar = async clave => clave === 'PEAJE:501'
        ? { clave, situacion: 'RECIBO_MECHITA', id_recibo_mechita: 77, id_resolucion: 31, fecha: '2026-12-01', id_chofer: 9 }
        : { clave, situacion: 'PENDIENTE_RESOLVER', id_viaje: null, id_viatico_chofer: 90,
            estimado: '12.00', fecha: fechaPendiente, id_chofer: choferPendiente };
    return {
        queries, inserts,
        restore() { pool.connect = originalConnect; model.buscar = originalBuscar; }
    };
}

test('Costos: agrega un viático pendiente al recibo del peaje sin crear otro recibo ni tocar la resolución original', async () => {
    const doubles = prepararDoubles();
    try {
        const result = await service.agruparConRecibo({
            id_recibo_mechita: 77,
            referencia_clave: 'PEAJE:501',
            motivo: 'Agrupación del viático con el peaje',
            costos: [{ clave: 'VIATICO:90', importe: '12.00' }]
        }, 5);
        assert.deepEqual(result, { ok: true, id_recibo_mechita: 77, numero_recibo: '2455', costos_agregados: 1 });
        assert.equal(doubles.inserts.length, 1);
        assert.deepEqual(doubles.inserts[0], [null, 90, '12.00', '12.00', 'Agrupación del viático con el peaje', 5, 77]);
        assert.equal(doubles.queries.some(q => q.sql.startsWith('INSERT INTO recibo_mechita')), false);
        assert.equal(doubles.queries.some(q => q.sql === 'COMMIT'), true);
        assert.equal(doubles.queries.some(q => q.sql === 'ROLLBACK'), false);
    } finally { doubles.restore(); }
});

test('Costos: rechaza agrupar costos de otro chofer o fecha y revierte la transacción', async () => {
    const doubles = prepararDoubles({ fechaPendiente: '2026-12-02' });
    try {
        await assert.rejects(service.agruparConRecibo({
            id_recibo_mechita: 77,
            referencia_clave: 'PEAJE:501',
            costos: [{ clave: 'VIATICO:90', importe: '12.00' }]
        }, 5), error => error.status === 409 && /mismo chofer y fecha/.test(error.message));
        assert.equal(doubles.inserts.length, 0);
        assert.equal(doubles.queries.some(q => q.sql === 'ROLLBACK'), true);
    } finally { doubles.restore(); }
});
