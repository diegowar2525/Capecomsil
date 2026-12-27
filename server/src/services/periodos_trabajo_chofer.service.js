const { createHash } = require('node:crypto');
const pool = require('../config/database');
const choferModel = require('../models/chofer.model');
const { lock } = require('../utils/transaction.lock');
const { createHttpError } = require('../utils/errors/http.error');
const { validateDate, validateId } = require('../utils/validators/common.validators');
const { validarPeriodosAdicionales } = require('../utils/validators/chofer.validators');

const periodos = chofer => [
    ...(chofer.fecha_inicio_trabajo ? [{ fecha_inicio: chofer.fecha_inicio_trabajo, fecha_fin: chofer.fecha_fin_trabajo }] : []),
    ...chofer.periodos_adicionales.map(({ fecha_inicio, fecha_fin }) => ({ fecha_inicio, fecha_fin }))
];
const diaAnterior = fecha => {
    const dia = new Date(fecha);
    dia.setUTCDate(dia.getUTCDate() - 1);
    return dia.toISOString().slice(0, 10);
};
const mismosPeriodos = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function planificar(antes, datos) {
    const { operacion } = datos ?? {};
    if (!['agregar', 'corregir', 'dividir'].includes(operacion)) {
        throw createHttpError('Selecciona una operación válida.', 400);
    }
    const fecha_inicio = validateDate(datos.fecha_inicio);
    const seleccionado = antes.find(p => p.fecha_inicio === datos.periodo);
    if (operacion !== 'agregar' && !seleccionado) {
        throw createHttpError('El período seleccionado cambió. Vuelve a abrir el panel.', 409);
    }
    const despues = antes.filter(p => operacion === 'agregar' || p !== seleccionado);
    let fecha_fin = datos.fecha_fin ? validateDate(datos.fecha_fin) : null;
    if (operacion === 'dividir') {
        if (fecha_inicio <= seleccionado.fecha_inicio || (seleccionado.fecha_fin && fecha_inicio > seleccionado.fecha_fin)) {
            throw createHttpError('La fecha de división debe estar dentro del período y ser posterior a su inicio.', 400);
        }
        despues.push({ ...seleccionado, fecha_fin: diaAnterior(fecha_inicio) });
        fecha_fin = seleccionado.fecha_fin;
    }
    if (operacion === 'agregar' && !fecha_fin) {
        const siguiente = antes.find(p => p.fecha_inicio > fecha_inicio);
        if (siguiente) fecha_fin = diaAnterior(siguiente.fecha_inicio);
    }
    if (fecha_fin && fecha_fin < fecha_inicio) {
        throw createHttpError('El último día debe ser igual o posterior al inicio.', 400);
    }
    despues.push({ fecha_inicio, fecha_fin });
    despues.sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    validarPeriodosAdicionales(despues.slice(1), despues[0].fecha_fin);
    if (mismosPeriodos(antes, despues)) throw createHttpError('Cambia alguna fecha para revisar la propuesta.', 400);
    return despues;
}

async function obtenerChofer(id, client) {
    const chofer = await choferModel.findById(id, client);
    if (!chofer) throw createHttpError('Chofer no encontrado.', 404);
    return chofer;
}

async function listar(id) {
    const chofer = await obtenerChofer(validateId(id));
    return { periodos: periodos(chofer) };
}

async function comparar(client, id, antes, despues) {
    const { rows } = await client.query(
        `WITH limites AS (
            SELECT COALESCE(range_agg(daterange(fecha_inicio, fecha_fin, '[]')), '{}'::datemultirange) AS cobertura
            FROM jsonb_to_recordset($2::jsonb) AS p(fecha_inicio date, fecha_fin date)
        ), propuesta AS (
            SELECT range_agg(daterange(fecha_inicio, fecha_fin, '[]')) AS cobertura
            FROM jsonb_to_recordset($3::jsonb) AS p(fecha_inicio date, fecha_fin date)
        ), viajes AS (
            SELECT fecha_inicio::date AS dia, array_agg(id_viaje ORDER BY id_viaje) AS ids FROM viaje
            WHERE id_chofer = $1 AND (estado = 'REGISTRADO' OR conservar_costos) GROUP BY dia
        ), dias AS (
            SELECT COALESCE(v.dia, r.fecha) AS dia, v.ids, r.id_remuneracion_chofer, r.total,
                   r.dentro_periodo_aplicado, r.adicional_historico, r.tipo_remuneracion_aplicado,
                   r.trabajo_realizado, r.es_domingo, r.id_feriado, c.importe_diario, c.adicional_dia_especial
            FROM viajes v FULL JOIN (SELECT * FROM remuneracion_chofer WHERE id_chofer = $1) r ON r.fecha = v.dia
            LEFT JOIN configuracion_remuneracion c USING (id_configuracion_remuneracion)
        ), cambios AS (
            SELECT dias.*, l.cobertura @> dia AS antes, p.cobertura @> dia AS despues
            FROM dias CROSS JOIN limites l CROSS JOIN propuesta p
            WHERE (l.cobertura @> dia) IS DISTINCT FROM (p.cobertura @> dia)
               OR ($2::jsonb = '[]'::jsonb AND id_remuneracion_chofer IS NOT NULL AND NOT (p.cobertura @> dia))
        )
        SELECT dia::text AS fecha, COALESCE(ids, '{}'::integer[]) AS viajes, antes, despues, total AS guardado,
               (CASE WHEN id_remuneracion_chofer IS NOT NULL THEN
                   CASE WHEN despues AND (trabajo_realizado OR (tipo_remuneracion_aplicado = 'DIARIO_FIJO' AND NOT es_domingo))
                       THEN importe_diario ELSE 0 END +
                   COALESCE(adicional_historico, CASE WHEN despues AND trabajo_realizado AND (es_domingo OR id_feriado IS NOT NULL)
                       THEN adicional_dia_especial ELSE 0 END) END)::numeric(12,2) AS propuesto,
               id_remuneracion_chofer, dentro_periodo_aplicado
         FROM cambios ORDER BY dia`,
        [id, JSON.stringify(antes), JSON.stringify(despues)]
    );
    return rows;
}

async function aplicar(client, chofer, antes, despues, impactos, usuario, motivo) {
    const id = chofer.id_chofer;
    const conservar = impactos
        .filter(r => r.id_remuneracion_chofer && r.dentro_periodo_aplicado == null &&
            (!antes.length || r.antes) !== r.despues)
        .map(r => ({ id: r.id_remuneracion_chofer, dentro: !antes.length || r.antes }));
    if (conservar.length) {
        await client.query(
            "UPDATE remuneracion_chofer r SET dentro_periodo_aplicado = d.dentro" +
            " FROM jsonb_to_recordset($1::jsonb) AS d(id integer, dentro boolean)" +
            " WHERE r.id_remuneracion_chofer = d.id",
            [JSON.stringify(conservar)]
        );
    }

    const [primero, ...adicionales] = despues;
    await client.query("SELECT set_config('capecomsil.revisando_periodos', 'on', true)");
    // Se retiran los intervalos obsoletos antes de escribir sus reemplazos para respetar la exclusión.
    const anteriores = chofer.periodos_adicionales;
    const coincide = (a, b) => a.fecha_inicio === b.fecha_inicio && a.fecha_fin === b.fecha_fin;
    const retirar = anteriores.filter(a => !adicionales.some(b => coincide(a, b)));
    const agregar = adicionales.filter(a => !anteriores.some(b => coincide(a, b)));
    await client.query(
        'DELETE FROM chofer_periodo_adicional WHERE id_chofer = $1 AND fecha_inicio = ANY($2::date[])',
        [id, retirar.map(p => p.fecha_inicio)]
    );
    await client.query(
        'UPDATE chofer SET fecha_inicio_trabajo = $2, fecha_fin_trabajo = $3 WHERE id_chofer = $1',
        [id, primero.fecha_inicio, primero.fecha_fin]
    );
    await client.query(
        'INSERT INTO chofer_periodo_adicional (id_chofer, fecha_inicio, fecha_fin)' +
        ' SELECT $1, fecha_inicio, fecha_fin FROM jsonb_to_recordset($2::jsonb) AS p(fecha_inicio date, fecha_fin date)',
        [id, JSON.stringify(agregar)]
    );
    await client.query(
        'INSERT INTO revision_periodos_trabajo_chofer (id_chofer, nombre_chofer, id_usuario, motivo, antes, despues)' +
        ' VALUES ($1, $2, $3, $4, $5, $6)',
        [id, chofer.nombre, usuario, motivo, JSON.stringify(antes), JSON.stringify(despues)]
    );
}

async function revisar(id, datos, usuario = null) {
    const idChofer = validateId(id);
    const motivo = typeof datos?.motivo === 'string' ? datos.motivo.trim() : '';
    if (usuario && (!motivo || motivo.length > 500)) throw createHttpError('Indica un motivo de hasta 500 caracteres.', 400);
    const client = await pool.connect();
    try {
        await client.query(usuario ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        if (usuario) await lock(client);
        const chofer = await obtenerChofer(idChofer, client);
        const antes = periodos(chofer);
        const despues = planificar(antes, datos);
        const impactos = await comparar(client, idChofer, antes, despues);
        const version = createHash('sha256').update(JSON.stringify({ idChofer, antes, despues, impactos })).digest('hex');
        if (usuario) {
            if (version !== datos.version) throw createHttpError('Los períodos o registros cambiaron. Revisa la vista previa actualizada.', 409);
            await aplicar(client, chofer, antes, despues, impactos, usuario, motivo);
        }
        await client.query('COMMIT');
        return { antes, despues, impactos, version };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { listar, revisar };
