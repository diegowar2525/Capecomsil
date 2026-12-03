const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
test('Migración 052 retira categorías y conserva peajes y gastos adicionales', async () => {
    const pool = require('../src/config/database');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const schema = 'sin_categorias_' + process.pid;
        await client.query('CREATE SCHEMA ' + schema);
        await client.query('SET LOCAL search_path TO ' + schema + ',public');
        const sql = fs.readFileSync(path.join(__dirname, '../../database/schema.historico.sql'), 'utf8');
        await client.query(sql.split('-- Gastos adicionales sin catálogo;')[0]);
        await client.query("INSERT INTO tipo_gasto(nombre,concepto_estimado) VALUES ('Peaje de prueba','PEAJE'),('Oficina',NULL)");
        await client.query("INSERT INTO gasto(id_tipo_gasto,monto,descripcion) SELECT id_tipo_gasto,5,nombre FROM tipo_gasto WHERE nombre IN ('Peaje de prueba','Oficina')");
        const before = (await client.query('SELECT sum(monto)::text total FROM gasto')).rows[0].total;
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/052_gastos_sin_categorias.sql'), 'utf8'));
        assert.equal((await client.query('SELECT sum(monto)::text total FROM gasto')).rows[0].total, before);
        assert.equal((await client.query("SELECT origen FROM gasto WHERE descripcion='Peaje de prueba'")).rows[0].origen, 'PEAJE');
        assert.equal((await client.query("SELECT origen FROM gasto WHERE descripcion='Oficina'")).rows[0].origen, 'OPERATIVO');
        assert.equal((await client.query("SELECT count(*) FROM information_schema.tables WHERE table_schema=current_schema() AND table_name='tipo_gasto'")).rows[0].count, '0');
        assert.equal((await client.query("SELECT count(*) FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='gasto' AND column_name='id_tipo_gasto'")).rows[0].count, '0');
    } finally {
        await client.query('ROLLBACK');
        client.release();
        await pool.end();
    }
});
