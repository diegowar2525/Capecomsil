const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDate, validateDecimal, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

async function completar(id, data, usuario) {
    id = validateId(id);
    const { concepto, desde } = data ?? {};
    const corregir = data?.corregir === true;
    if (!['peaje', 'viatico'].includes(concepto) || typeof desde !== 'string' ||
        !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(desde))
        throw createHttpError('Indique concepto, fecha y hora de inicio', 400);
    validateDate(desde.slice(0, 10));
    if (corregir && concepto !== 'viatico') throw createHttpError('La corrección histórica solo se admite para viáticos', 400);
    const importe = validateDecimal(data.importe, 'importe', 10, 2);
    const motivo = validateOptionalText(data.motivo, 'motivo', 500);
    if (!motivo || Number(importe) < 0) throw createHttpError('Indique el motivo y un importe no negativo', 400);
    const tabla = concepto === 'peaje' ? 'configuracion_peaje_trayecto' : 'configuracion_viatico_trayecto';
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await lock(client);
        const [ruta] = (await client.query(`SELECT id_terminal_origen, id_gasolinera_destino,
            $2::timestamp < timezone('America/Guayaquil',clock_timestamp()) pasado
            FROM trayecto WHERE id_trayecto=$1 AND estado FOR UPDATE`, [id, desde])).rows;
        if (!ruta) throw createHttpError('Se requiere un trayecto activo', 409);
        if (!ruta.pasado) throw createHttpError('Seleccione un inicio anterior al momento actual', 400);
        if (concepto === 'viatico' && !(ruta.id_terminal_origen && ruta.id_gasolinera_destino))
            throw createHttpError('El viático solo aplica de terminal a gasolinera', 400);
        let hasta = null;
        if (corregir) {
            const [anterior] = (await client.query(`
                SELECT id_configuracion_viatico_trayecto id, vigente_hasta::text hasta,
                    vigente_desde < $2::timestamp AS se_puede_dividir
                FROM configuracion_viatico_trayecto
                WHERE id_trayecto=$1 AND tsrange(vigente_desde,vigente_hasta,'[)') @> $2::timestamp
                FOR UPDATE`, [id, desde])).rows;
            if (!anterior?.hasta || !anterior.se_puede_dividir) {
                throw createHttpError('Seleccione un instante posterior al inicio y dentro de una vigencia cerrada de viático', 409);
            }
            hasta = anterior.hasta;
            await client.query(`
                UPDATE configuracion_viatico_trayecto SET vigente_hasta=$2::timestamp
                WHERE id_configuracion_viatico_trayecto=$1`, [anterior.id, desde]);
        }
        const [alta] = (await client.query(`
            INSERT INTO ${tabla}(id_trayecto,importe,vigente_desde,vigente_hasta)
            SELECT $1,$2,$3::timestamp,COALESCE($4::timestamp,(SELECT min(vigente_desde) FROM ${tabla}
                WHERE id_trayecto=$1 AND vigente_desde>$3::timestamp))
            WHERE NOT EXISTS (SELECT FROM ${tabla} WHERE id_trayecto=$1
                AND tsrange(vigente_desde,vigente_hasta,'[)') @> $3::timestamp)
            RETURNING id_${tabla} AS id, vigente_desde::text desde, vigente_hasta::text hasta`,
            [id, importe, desde, hasta])).rows;
        if (!alta) throw createHttpError('Ya existe una configuración para ese instante', 409);
        await client.query(`INSERT INTO alta_historica_trayecto
            (id_trayecto,id_usuario,motivo,concepto,id_configuracion,importe,desde,hasta)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, usuario, motivo, concepto, alta.id, importe, alta.desde, alta.hasta]);
        await client.query('COMMIT');
        return alta;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally { client.release(); }
}
module.exports = { completar };
