const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/database');
const { cerrarPorAjuste } = require('../src/services/ajuste_factura.service');

test('Cierre por ajuste exige motivo y saldo positivo inferior al 5 % sin crear pagos', async () => {
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(pool.options.host));
    const client = await pool.connect();
    const release = client.release;
    const connect = pool.connect;
    try {
        await client.query(`
            CREATE TEMP TABLE factura_proveedor (
                id_factura_proveedor int PRIMARY KEY, total numeric, estado text DEFAULT 'REGISTRADA',
                importe_pagado_previo numeric DEFAULT 0, importe_ajuste_cierre numeric(14,2) DEFAULT 0,
                fecha_ajuste_cierre timestamptz, motivo_ajuste_cierre text, usuario_ajuste_cierre int
            );
            CREATE TEMP TABLE pago_proveedor (id_factura_proveedor int, monto numeric, estado text);
            INSERT INTO factura_proveedor(id_factura_proveedor, total) VALUES (1, 100), (2, 100), (3, 100);
            INSERT INTO pago_proveedor VALUES (1, 95.01, 'REGISTRADO'), (2, 95, 'REGISTRADO'), (3, 100, 'REGISTRADO');
        `);
        pool.connect = async () => client;
        client.release = () => {};
        await assert.rejects(cerrarPorAjuste('proveedor', '1', { motivo: ' ' }, 1), { status: 400 });
        const ajuste = await cerrarPorAjuste('proveedor', '1', { motivo: 'Diferencia autorizada' }, 1);
        assert.equal(ajuste.importe_ajuste_cierre, '4.99');
        assert.equal(ajuste.motivo_ajuste_cierre, 'Diferencia autorizada');
        for (const id of ['1', '2', '3']) {
            await assert.rejects(cerrarPorAjuste('proveedor', id, { motivo: 'Segundo intento' }, 1), { status: 409 });
        }
        const { rows: [pagos] } = await client.query('SELECT count(*)::int cantidad, sum(monto)::text total FROM pago_proveedor');
        assert.deepEqual(pagos, { cantidad: 3, total: '290.01' });
    } finally {
        pool.connect = connect;
        release.call(client);
        await pool.end();
    }
});
