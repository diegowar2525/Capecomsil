const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('057: migrar desde 056 conserva evidencia y documentos sin inventar distancia de anulados', async () => {
    const pool = require('../src/config/database'), c = await pool.connect();
    try {
        await c.query('BEGIN');
        await c.query('CREATE SCHEMA migracion_057_prueba');
        await c.query('SET search_path TO migracion_057_prueba,public');
        const schema = fs.readFileSync(path.join(__dirname, '../../database/schema.historico.sql'), 'utf8');
        await c.query(schema.split('-- Migración 057:')[0]);
        await c.query(fs.readFileSync(path.join(__dirname, '../../database/seed.sql'), 'utf8'));
        const viaje = (await c.query("SELECT id_viaje FROM costo_viaje WHERE tipo_costo='COMBUSTIBLE' LIMIT 1")).rows[0].id_viaje;
        await c.query("UPDATE viaje SET estado='ANULADO' WHERE id_viaje=$1", [viaje]);
        const previos = (await c.query('SELECT to_jsonb(c) datos FROM costo_viaje c WHERE id_viaje=$1 ORDER BY id_costo', [viaje])).rows.map(r=>r.datos);
        const documentos = (await c.query('SELECT * FROM costo_resolucion ORDER BY id_resolucion')).rows;
        await c.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/057_viajes_anulados_costos.sql'), 'utf8'));
        const actual = (await c.query('SELECT * FROM viaje WHERE id_viaje=$1', [viaje])).rows[0];
        assert.equal(actual.estado, 'ANULADO');
        assert.equal(actual.conservar_costos, true);
        assert.equal(actual.kilometraje_efectivo, null);
        const audit = (await c.query('SELECT costos_originales FROM migracion_057_viaje WHERE id_viaje=$1', [viaje])).rows[0];
        assert.deepEqual(audit.costos_originales.sort((a,b)=>a.id_costo-b.id_costo), previos);
        assert.deepEqual((await c.query('SELECT * FROM costo_resolucion ORDER BY id_resolucion')).rows, documentos);
        assert.equal((await c.query("SELECT count(*)::int n FROM costo_viaje WHERE id_viaje=$1 AND tipo_costo='COMBUSTIBLE'", [viaje])).rows[0].n, 0);
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
    } finally {
        await c.query('ROLLBACK');
        await c.query('DROP SCHEMA IF EXISTS migracion_057_prueba CASCADE');
        c.release(); await pool.end();
    }
});
