const { createHash } = require('node:crypto');
const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateOptionalText } = require('../utils/validators/common.validators');
const { validateConfiguracion } = require('../utils/validators/remuneracion.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { formatoInstante, planificarVigencia, rangoAfectado } = require('../utils/vigencias_historicas');

async function listar(client = pool) {
    const { rows } = await client.query(`SELECT
        to_char(timezone('America/Guayaquil', statement_timestamp()), ${formatoInstante}) AS ahora,
        COALESCE((SELECT jsonb_agg(v ORDER BY v.desde) FROM (
            SELECT id_configuracion_remuneracion AS id, importe_diario::text AS importe,
                importe_diario::text, adicional_dia_especial::text, observacion,
                to_char(vigente_desde, ${formatoInstante}) AS desde,
                to_char(vigente_hasta, ${formatoInstante}) AS hasta
            FROM configuracion_remuneracion WHERE reemplazada_en IS NULL
        ) v), '[]'::jsonb) AS vigencias`);
    return rows[0];
}

async function comparar(client, plan) {
    const { desde, hasta } = rangoAfectado(plan);
    const { rows } = await client.query(`WITH candidatos AS MATERIALIZED (
        SELECT r.*, c.nombre AS chofer, c.fecha_inicio_trabajo,
            instante_costo_diario(r.id_chofer,r.fecha) AS instante
        FROM remuneracion_chofer r JOIN chofer c USING(id_chofer)
        WHERE r.fecha >= $1::timestamp::date AND ($2::timestamp IS NULL OR r.fecha <= $2::timestamp::date)
    ), comparacion AS (
        SELECT r.id_remuneracion_chofer, r.fecha::text, r.chofer, r.total AS guardado,
            CASE WHEN v.importe IS NULL THEN NULL
                WHEN NOT COALESCE(r.dentro_periodo_aplicado, r.fecha_inicio_trabajo IS NULL OR EXISTS (
                    SELECT 1 FROM chofer_periodos_trabajo p WHERE p.id_chofer=r.id_chofer
                        AND daterange(p.fecha_inicio,p.fecha_fin,'[]') @> r.fecha
                )) THEN COALESCE(r.adicional_historico,0)
                ELSE CASE WHEN r.trabajo_realizado OR (r.tipo_remuneracion_aplicado='DIARIO_FIJO' AND NOT r.es_domingo)
                        THEN v.importe ELSE 0 END
                    + COALESCE(r.adicional_historico, CASE WHEN r.trabajo_realizado AND (r.es_domingo OR r.id_feriado IS NOT NULL)
                        THEN v.adicional_dia_especial ELSE 0 END)
            END AS propuesto
        FROM candidatos r LEFT JOIN jsonb_to_recordset($3::jsonb)
            AS v(desde timestamp,hasta timestamp,importe numeric,adicional_dia_especial numeric)
            ON tsrange(v.desde,v.hasta,'[)') @> r.instante
        WHERE r.instante <@ tsrange($1::timestamp,$2::timestamp,'[)')
    ) SELECT * FROM comparacion WHERE guardado IS DISTINCT FROM propuesto ORDER BY fecha,id_remuneracion_chofer`,
    [desde, hasta, JSON.stringify(plan.despues)]);
    return rows;
}

async function revisar(data, usuario = null) {
    const validada = validateConfiguracion(data);
    const motivo = usuario === null ? null : validateOptionalText(data.motivo, 'Motivo', 500);
    if (usuario !== null && !motivo) throw createHttpError('Indica el motivo para guardar la vigencia', 400);
    const client = await pool.connect();
    try {
        await client.query(usuario === null ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
        if (usuario !== null) await lock(client);
        const { vigencias, ahora } = await listar(client);
        const plan = planificarVigencia(vigencias, ahora, data, {
            importe: validada.importe_diario, adicional_dia_especial: validada.adicional_dia_especial
        });
        const impactos = await comparar(client, plan);
        const version = createHash('sha256').update(JSON.stringify([vigencias, plan, impactos])).digest('hex');
        if (usuario === null) {
            await client.query('COMMIT');
            return { antes: vigencias, ...plan, impactos, version };
        }
        if (data.version !== version) throw createHttpError('Las vigencias o remuneraciones cambiaron. Revisa la nueva vista previa.', 409);
        const { operacion, anterior, propuesta, izquierda } = plan;
        if (anterior) await client.query(`UPDATE configuracion_remuneracion SET reemplazada_en=clock_timestamp()
            WHERE id_configuracion_remuneracion=$1`, [anterior.id]);
        const insertar = async v => (await client.query(`INSERT INTO configuracion_remuneracion
            (vigente_desde,vigente_hasta,importe_diario,adicional_dia_especial,observacion)
            VALUES($1,$2,$3,$4,$5) RETURNING id_configuracion_remuneracion AS id`,
        [v.desde,v.hasta,v.importe,v.adicional_dia_especial,v.observacion])).rows[0].id;
        const idIzquierda = izquierda ? await insertar(izquierda) : null;
        const id = await insertar(propuesta);
        await client.query(`INSERT INTO revision_vigencia_remuneracion(id_usuario,motivo,id_configuracion_nueva,detalle)
            VALUES($1,$2,$3,$4)`, [usuario,motivo,id,{ operacion, anterior, propuesta: { ...propuesta, id }, idIzquierda }]);
        await client.query('COMMIT');
        return { ...propuesta, id };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { listar, revisar };
