const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');

test('091 y 092 conservan el origen de tickets compartidos, pendientes y anulados', async () => {
    assert.ok(['localhost','127.0.0.1','::1'].includes(pool.options.host));
    const client = await pool.connect();
    const schema = 'test_migracion_recibos_' + process.pid;
    const sql = file => fs.readFileSync(path.join(__dirname,'../../database',file),'utf8');
    try {
        await client.query('CREATE SCHEMA ' + schema);
        await client.query('SET search_path TO ' + schema + ',public');
        const base = sql('schema.sql').split('CREATE TABLE recibo_mechita (')[0];
        await client.query(base);
        await client.query(`INSERT INTO gasto(fecha,monto,descripcion,numero_comprobante) VALUES
            ('2026-02-05',7,'Agua','T-1'),('2026-02-05',4,'Otros',' T-1 '),('2026-02-06',9,'Pendiente',NULL);
            INSERT INTO movimiento_financiero_historico(fecha,concepto,beneficiario,monto,numero_comprobante)
            VALUES ('2026-02-05','ANTICIPO_SUELDO','Prueba',15,'T-1'),
                   ('2026-02-05','DESEMBOLSO_PENDIENTE','Prueba',99,'T-2');
            UPDATE gasto SET estado='ANULADO',fecha_anulacion=now(),motivo_anulacion='Anulado para ensayo' WHERE monto=4`);
        await client.query(sql('migrations/091_recibos_mechita_vigencias.sql'));
        await client.query(sql('migrations/092_recibos_mechita_integral.sql'));
        await client.query(sql('migrations/093_gastos_pagados_por_capecomsil.sql'));
        await client.query(`INSERT INTO gasto(fecha,monto,descripcion,pagado_por)
            VALUES ('2026-02-06',6,'Compra directa','CAPECOMSIL')`);
        await client.query(sql('revision_092.sql'));
        const {rows:[r]} = await client.query(`SELECT count(*)::int lineas,count(distinct id_recibo_mechita)::int recibos,
            sum(monto) total,sum(monto) FILTER(WHERE numero IS NULL) pendiente FROM estado_recibo_mechita`);
        assert.deepEqual(r,{lineas:3,recibos:1,total:'31.00',pendiente:'9.00'});
    } finally {
        await client.query('ROLLBACK');
        await client.query('SET search_path TO public');
        await client.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
        client.release();
        await pool.end();
    }
});
