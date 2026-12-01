const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');
async function main() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        const { rowCount } = await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='configuracion_peaje_trayecto' AND column_name='vigente_desde'");
        if (!rowCount) await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/054_peajes_vigencia_instante.sql'), 'utf8'));
        await client.query('COMMIT');
        console.log('Migración 054 aplicada: peajes integrados con historial.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
