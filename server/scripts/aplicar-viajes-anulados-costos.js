const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');

async function main() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        if (!(await client.query("SELECT to_regclass('migracion_056_gasto') tabla")).rows[0].tabla) {
            throw new Error('Aplicar primero la migración 056 de costos independientes.');
        }
        const aplicada = await client.query(`SELECT 1 FROM information_schema.columns
            WHERE table_schema=current_schema() AND table_name='viaje' AND column_name='conservar_costos'`);
        if (!aplicada.rowCount) {
            await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/057_viajes_anulados_costos.sql'), 'utf8'));
        }
        await client.query('COMMIT');
        console.log('Migración 057 lista: anulación independiente de costos; revisar evidencia en migracion_057_viaje.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
