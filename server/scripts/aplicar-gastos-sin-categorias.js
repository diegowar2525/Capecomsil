const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');
async function main() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        if ((await client.query("SELECT to_regclass('migracion_056_gasto') tabla")).rows[0].tabla) {
            await client.query('COMMIT');
            console.log('056 instalada: gastos ya son exclusivamente adicionales.');
            return;
        }
        const pending = await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='gasto' AND column_name='id_tipo_gasto'");
        if (pending.rowCount) await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/052_gastos_sin_categorias.sql'), 'utf8'));
        const sinViaje = await client.query("SELECT 1 FROM pg_constraint WHERE conrelid='gasto'::regclass AND conname='gasto_adicional_sin_viaje'");
        if (!sinViaje.rowCount) await client.query(fs.readFileSync(path.join(__dirname, '../../database/migrations/053_gastos_adicionales_sin_viaje.sql'), 'utf8'));
        await client.query('COMMIT');
        console.log('Migraciones 052 y 053 listas: gastos adicionales sin categorías ni viajes.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
