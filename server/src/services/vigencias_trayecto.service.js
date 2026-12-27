const { createHash } = require('node:crypto');
const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { validateId, validateDate, validateDecimal, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');
const { viajesParaViatico, asignacionesPorRuta } = require('../models/viatico_chofer.model');

const tablas = new Map([
    ['peaje', 'configuracion_peaje_trayecto'], ['viatico', 'configuracion_viatico_trayecto']
]);
const formato = "'YYYY-MM-DD HH24:MI:SS.US'";
const vigenteEn = (v, instante) => v.desde <= instante && (v.hasta === null || instante < v.hasta);

function instante(value, campo) {
    const match = typeof value === 'string' && /^(\d{4}-\d\d-\d\d)[T ]((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,6}))?)?$/.exec(value);
    if (!match) throw createHttpError(`Indica una fecha y hora válida en ${campo}`, 400);
    validateDate(match[1]);
    return `${match[1]} ${match[2]}:${match[3] ?? '00'}.${(match[4] ?? '').padEnd(6, '0')}`;
}

async function consultar(client, id, concepto) {
    const tabla = tablas.get(concepto);
    if (!tabla) throw createHttpError('Selecciona peaje o viático', 400);
    const { rows: [ruta] } = await client.query(`SELECT id_trayecto, nombre, estado, id_terminal_origen,
        id_gasolinera_destino, to_char(timezone('America/Guayaquil', statement_timestamp()), ${formato}) ahora
        FROM trayecto WHERE id_trayecto=$1`, [id]);
    if (!ruta) throw createHttpError('Trayecto no encontrado', 404);
    if (concepto === 'viatico' && !(ruta.id_terminal_origen && ruta.id_gasolinera_destino)) {
        throw createHttpError('El viático corresponde al sentido de terminal a gasolinera', 400);
    }
    const { rows: vigencias } = await client.query(`SELECT id_${tabla} AS id, importe,
        to_char(vigente_desde, ${formato}) desde, to_char(vigente_hasta, ${formato}) hasta,
        ${concepto === 'peaje' ? 'observacion' : 'NULL::text AS observacion'}
        FROM ${tabla} WHERE id_trayecto=$1 AND reemplazada_en IS NULL ORDER BY vigente_desde`, [id]);
    return { ruta, vigencias };
}

function planificar({ ruta, vigencias }, data) {
    const { operacion } = data;
    if (!ruta.estado) throw createHttpError('Se requiere un trayecto activo', 409);
    if (!['completar', 'dividir', 'corregir'].includes(operacion)) throw createHttpError('Selecciona una operación', 400);
    const desde = instante(data.desde, 'Desde');
    if (desde >= ruta.ahora) throw createHttpError('Selecciona un inicio anterior al momento actual', 400);
    const importe = validateDecimal(data.importe, 'Importe', 10, 2);

    const idAnterior = operacion === 'completar' ? null : validateId(data.id_vigencia);
    const anterior = vigencias.find(v => v.id === idAnterior) ?? null;
    if (operacion !== 'completar' && !anterior) throw createHttpError('La vigencia cambió. Vuelve a cargar el trayecto.', 409);
    const siguiente = vigencias.find(v => v.desde > desde);
    const hasta = operacion === 'dividir' ? anterior.hasta
        : data.hasta ? instante(data.hasta, 'Hasta') : operacion === 'completar' ? siguiente?.desde ?? null : null;
    if (hasta !== null && hasta <= desde) throw createHttpError('Hasta debe ser posterior a Desde', 400);
    if (operacion === 'dividir' && (desde <= anterior.desde || !vigenteEn(anterior, desde))) {
        throw createHttpError('Elige un instante dentro de la vigencia que quieres dividir', 409);
    }
    const otras = vigencias.filter(v => v.id !== anterior?.id);
    if (otras.some(v => (hasta === null || v.desde < hasta) && (v.hasta === null || desde < v.hasta))) {
        throw createHttpError('El intervalo se superpone con otra vigencia', 409);
    }
    const propuesta = { id: -1, desde, hasta, importe, observacion: anterior?.observacion ?? null };
    const izquierda = operacion === 'dividir' ? { ...anterior, id: -2, hasta: desde } : null;
    const despues = [...otras, ...(izquierda ? [izquierda] : []), propuesta].sort((a, b) => a.desde.localeCompare(b.desde));
    return { operacion, anterior, propuesta, izquierda, despues };
}

const condicionesViajes = `
    (v.estado='REGISTRADO' OR v.conservar_costos)
    AND COALESCE(v.instante_configuracion, instante_para_fecha(v.fecha_inicio)) <@
        tsrange($2::timestamp,$3::timestamp,'[)')`;

async function impactosPeaje(client, id, desde, hasta, nuevas) {
    const { rows } = await client.query(`
        WITH afectados AS (SELECT DISTINCT v.id_viaje FROM viaje v JOIN tramo_viaje t USING (id_viaje)
            WHERE t.id_trayecto=$1 AND ${condicionesViajes})
        SELECT v.id_viaje, v.fecha_inicio::text fecha, c.nombre chofer,
            SUM(t.peaje_aplicado) AS guardado,
            CASE WHEN COUNT(nuevo.importe)=COUNT(*) THEN SUM(nuevo.importe) END AS propuesto
        FROM afectados JOIN viaje v USING(id_viaje) JOIN chofer c USING(id_chofer) JOIN tramo_viaje t USING(id_viaje)
        LEFT JOIN LATERAL (
            SELECT CASE WHEN t.id_trayecto<>$1 THEN t.peaje_aplicado ELSE (
                SELECT importe FROM jsonb_to_recordset($4::jsonb) AS p(importe numeric, desde timestamp, hasta timestamp)
                WHERE tsrange(p.desde,p.hasta,'[)') @> COALESCE(v.instante_configuracion, instante_para_fecha(v.fecha_inicio))
            ) END AS importe
        ) nuevo ON true
        GROUP BY v.id_viaje,c.nombre ORDER BY v.fecha_inicio,v.id_viaje`, [id, desde, hasta, JSON.stringify(nuevas)]);
    return rows;
}

async function impactosViatico(client, id, desde, hasta, nuevas) {
    const { rows: dias } = await client.query(`SELECT DISTINCT v.id_chofer, v.fecha_inicio::text fecha, c.nombre chofer,
        a.id_configuracion_viatico, a.id_viatico_chofer
        FROM viaje v JOIN detalle_viaje d USING(id_viaje) JOIN trayecto t
            ON t.id_terminal_origen=d.id_terminal AND t.id_gasolinera_destino=d.id_gasolinera
        JOIN chofer c USING(id_chofer)
        LEFT JOIN viatico_chofer a ON a.id_chofer=v.id_chofer AND a.fecha=v.fecha_inicio
        WHERE t.id_trayecto=$1 AND ${condicionesViajes}
        ORDER BY fecha, v.id_chofer`, [id, desde, hasta]);
    const impactos = [];
    for (const dia of dias) {
        const { rows: costos } = await client.query(`SELECT v.id_viaje, COALESCE(cv.valor,0) AS guardado
            FROM viaje v LEFT JOIN costo_viaje cv ON cv.id_viaje=v.id_viaje AND cv.tipo_costo='VIATICO'
            WHERE v.id_chofer=$1 AND v.fecha_inicio=$2 AND (v.estado='REGISTRADO' OR v.conservar_costos)
            ORDER BY v.id_viaje`, [dia.id_chofer, dia.fecha]);
        let asignaciones = null;
        if (!dia.id_configuracion_viatico) {
            const viajes = await viajesParaViatico(client, dia.id_chofer, dia.fecha, null, { idTrayecto: id, vigencias: nuevas });
            asignaciones = asignacionesPorRuta(viajes, Boolean(dia.id_viatico_chofer));
        }
        const montos = new Map(asignaciones?.map(v => [v.id_viaje, v.importe]));
        impactos.push(...costos.map(c => ({ ...c, fecha: dia.fecha, chofer: dia.chofer,
            propuesto: asignaciones === null ? c.guardado : montos.get(c.id_viaje) ?? '0.00' })));
    }
    return { dias, impactos };
}

async function previsualizar(client, id, data) {
    const estado = await consultar(client, id, data.concepto);
    const plan = planificar(estado, data);
    const { anterior, propuesta, despues, operacion } = plan;
    const desde = anterior && operacion === 'corregir' && anterior.desde < propuesta.desde ? anterior.desde : propuesta.desde;
    const hasta = anterior && operacion === 'corregir' && (anterior.hasta === null ||
        (propuesta.hasta !== null && anterior.hasta > propuesta.hasta)) ? anterior.hasta : propuesta.hasta;
    const resultado = data.concepto === 'peaje'
        ? { impactos: await impactosPeaje(client, id, desde, hasta, despues), dias: [] }
        : await impactosViatico(client, id, desde, hasta, despues);
    const impactos = resultado.impactos.filter(v => v.propuesto === null || Number(v.propuesto) !== Number(v.guardado));
    const version = createHash('sha256').update(JSON.stringify([id, data.concepto, estado.vigencias, plan, resultado])).digest('hex');
    return { antes: estado.vigencias, ...plan, impactos, dias: resultado.dias, version };
}

const listar = (id, concepto) => consultar(pool, validateId(id), concepto);

async function revisar(id, data = {}, usuario = null) {
    id = validateId(id);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw createHttpError('Indica los datos de la vigencia', 400);
    const motivo = usuario === null ? null : validateOptionalText(data.motivo, 'Motivo', 500);
    if (usuario !== null && !motivo) throw createHttpError('Indica el motivo para guardar la vigencia', 400);
    const client = await pool.connect();
    try {
        await client.query(usuario === null ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
        if (usuario !== null) await lock(client);
        const { dias, ...vista } = await previsualizar(client, id, data);
        if (usuario === null) {
            await client.query('COMMIT');
            return vista;
        }
        if (data.version !== vista.version) throw createHttpError('Las vigencias o los viajes cambiaron. Genera otra vista previa.', 409);
        const tabla = tablas.get(data.concepto);
        const { anterior, izquierda, propuesta, operacion } = vista;
        if (anterior) await client.query(`UPDATE ${tabla} SET reemplazada_en=clock_timestamp() WHERE id_${tabla}=$1`, [anterior.id]);
        const guardar = async v => (await client.query(`INSERT INTO ${tabla} (id_trayecto, importe, vigente_desde, vigente_hasta
            ${data.concepto === 'peaje' ? ', observacion' : ''}) VALUES ($1,$2,$3,$4${data.concepto === 'peaje' ? ',$5' : ''})
            RETURNING id_${tabla} AS id`, [id, v.importe, v.desde, v.hasta, ...(data.concepto === 'peaje' ? [v.observacion] : [])])).rows[0].id;
        const idIzquierda = izquierda ? await guardar(izquierda) : null;
        const idNuevo = await guardar(propuesta);
        if (dias.length) {
            await client.query(`INSERT INTO viatico_trayecto_preservado(id_viaje,id_chofer,fecha)
                SELECT v.id_viaje,v.id_chofer,v.fecha_inicio FROM viaje v
                JOIN jsonb_to_recordset($1::jsonb) AS d(id_chofer int,fecha date) ON d.id_chofer=v.id_chofer AND d.fecha=v.fecha_inicio
                WHERE v.estado='REGISTRADO' OR v.conservar_costos
                ON CONFLICT(id_viaje) DO UPDATE SET id_chofer=EXCLUDED.id_chofer,fecha=EXCLUDED.fecha`, [JSON.stringify(dias)]);
        }
        await client.query(`INSERT INTO alta_historica_trayecto
            (id_trayecto,id_usuario,motivo,concepto,id_configuracion,importe,desde,hasta,detalle)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, usuario, motivo, data.concepto, idNuevo, propuesta.importe,
            propuesta.desde, propuesta.hasta, { operacion, anterior, idIzquierda }]);
        await client.query('COMMIT');
        return { ...propuesta, id: idNuevo };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { listar, revisar };
