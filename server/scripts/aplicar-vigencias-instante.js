const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');

const main = async () => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(72631,1)');
        const { rows } = await client.query(`
            SELECT
                EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'configuracion_peaje_trayecto'::regclass
                    AND conname = 'peaje_vigencia_instante') AS previa,
                EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'modalidad_tarifa_gasolinera'::regclass
                    AND tgname = 'a00_vigencia_instante' AND NOT tgisinternal) AS aplicada
        `);
        if (!rows[0].previa) {
            throw new Error('Debe aplicar primero la migración 054 de peajes.');
        }
        if (!rows[0].aplicada) {
            const sql = fs.readFileSync(path.join(__dirname, '../../database/migrations/055_vigencias_instante.sql'), 'utf8');
            await client.query(sql);
        }
        // Una base con la primera 055 puede conservar el FOREACH sobre TG_ARGV nulo.
        // Corregir solo esa línea incluso cuando la migración ya está aplicada.
        await client.query(fs.readFileSync(path.join(__dirname, '../../database/corregir_vigencia_055.sql'), 'utf8'));
        await client.query('COMMIT');
        console.log('Migración 055 lista: vigencias por instante.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
};

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
