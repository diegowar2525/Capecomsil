const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/database');

// Sin --aplicar solo consulta la función instalada. La comprobación de altas
// usa exclusivamente una tabla temporal, sin tocar datos ni secuencias reales.
const main = async () => {
    const aplicar = process.argv.includes('--aplicar');
    const client = await pool.connect();
    try {
        await client.query(aplicar ? 'BEGIN' : 'BEGIN READ ONLY');
        if (aplicar) {
            const sql = fs.readFileSync(path.join(__dirname, '../../database/corregir_vigencia_055.sql'), 'utf8');
            await client.query(sql);
            await client.query(`
                CREATE TEMP TABLE prueba_correccion_vigencia_055 (
                    importe NUMERIC, fecha_inicio DATE, fecha_fin DATE,
                    vigente_desde TIMESTAMP, vigente_hasta TIMESTAMP
                ) ON COMMIT DROP;
                CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE
                    ON prueba_correccion_vigencia_055 FOR EACH ROW
                    EXECUTE FUNCTION public.gestionar_vigencia_instante();
                INSERT INTO prueba_correccion_vigencia_055 (importe) VALUES (15);
                INSERT INTO prueba_correccion_vigencia_055 (importe) VALUES (32);
            `);
            const { rows } = await client.query(`
                SELECT count(*) = 2
                    AND count(*) FILTER (WHERE vigente_hasta IS NULL) = 1
                    AND max(vigente_hasta) = max(vigente_desde)
                    AND bool_and(fecha_inicio = vigente_desde::date)
                    AND bool_and(vigente_hasta IS NULL OR vigente_hasta > vigente_desde)
                    AS correcto
                FROM prueba_correccion_vigencia_055
            `);
            if (!rows[0].correcto) throw new Error('Falló la prueba de cierre automático; se revierte la corrección.');
        }
        const { rows } = await client.query(`
            SELECT strpos(prosrc, 'FOREACH clave IN ARRAY COALESCE(TG_ARGV, ARRAY[]::TEXT[]) LOOP') > 0 AS corregida
            FROM pg_proc WHERE oid = 'public.gestionar_vigencia_instante()'::regprocedure
        `);
        if (aplicar && !rows[0].corregida) throw new Error('No se confirmó la corrección instalada.');
        await client.query('COMMIT');
        console.log(rows[0].corregida
            ? 'Función 055 corregida.' + (aplicar ? ' Altas consecutivas y cierre automático verificados en tabla temporal.' : '')
            : 'Función 055 pendiente de corrección. Ejecutar este script con --aplicar para corregirla.');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
};

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
