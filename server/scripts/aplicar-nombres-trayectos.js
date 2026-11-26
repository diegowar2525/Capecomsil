const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const pool = require('../src/config/database');

async function main() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        const applied = await client.query("SELECT 1 FROM pg_trigger WHERE tgrelid='trayecto'::regclass AND tgname='trayecto_nombre_automatico'");
        if (applied.rowCount) {
            console.log('La migración 044 ya está aplicada.');
            await client.query('ROLLBACK');
            return;
        }
        await client.query('LOCK TABLE terminal, gasolinera, trayecto IN ACCESS EXCLUSIVE MODE');
        const snapshot = async () => (await client.query('SELECT * FROM trayecto ORDER BY id_trayecto')).rows.map(({ nombre, ...row }) => row);
        const before = await snapshot();
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/044_trayectos_nombre_automatico.sql'), 'utf8'));
        assert.deepEqual(await snapshot(), before);
        await client.query('COMMIT');
        console.log(`Migración 044 aplicada: ${before.length} trayectos. Distancias y referencias conservadas.`);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
