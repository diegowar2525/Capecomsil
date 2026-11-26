const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');

async function main() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631, 47)');
        const { rows } = await client.query("SELECT to_regclass('costo_resolucion') AS tabla");
        if (rows[0].tabla) {
            await client.query('ROLLBACK');
            console.log('La migración 047 ya está aplicada.');
            return;
        }
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/047_costos_operativos.sql'), 'utf8'));
        await client.query('COMMIT');
        console.log('Migración 047 aplicada. Se conservaron los registros existentes.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
