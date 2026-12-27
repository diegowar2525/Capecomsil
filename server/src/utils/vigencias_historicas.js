const { validateId, validateDate } = require('./validators/common.validators');
const { createHttpError } = require('./errors/http.error');

const formatoInstante = "'YYYY-MM-DD HH24:MI:SS.US'";

function instante(value, campo) {
    const match = typeof value === 'string' && /^(\d{4}-\d\d-\d\d)[T ]((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,6}))?)?$/.exec(value);
    if (!match) throw createHttpError(`Indica una fecha y hora válida en ${campo}`, 400);
    validateDate(match[1]);
    return `${match[1]} ${match[2]}:${match[3] ?? '00'}.${(match[4] ?? '').padEnd(6, '0')}`;
}

function planificarVigencia(vigencias, ahora, data, valores) {
    const { operacion } = data;
    if (!['completar', 'dividir', 'corregir'].includes(operacion)) throw createHttpError('Selecciona una operación', 400);
    const desde = instante(data.desde, 'Desde');
    if (desde >= ahora) throw createHttpError('Selecciona un inicio anterior al momento actual', 400);
    const idAnterior = operacion === 'completar' ? null : validateId(data.id_vigencia);
    const anterior = vigencias.find(v => v.id === idAnterior) ?? null;
    if (idAnterior !== null && !anterior) throw createHttpError('La vigencia cambió. Vuelve a cargar el catálogo.', 409);
    const siguiente = vigencias.find(v => v.desde > desde);
    const hasta = operacion === 'dividir' ? anterior.hasta
        : data.hasta ? instante(data.hasta, 'Hasta') : operacion === 'completar' ? siguiente?.desde ?? null : null;
    if (hasta !== null && hasta <= desde) throw createHttpError('Hasta debe ser posterior a Desde', 400);
    if (operacion === 'dividir' && desde <= anterior.desde) {
        throw createHttpError('Elige un instante dentro de la vigencia que quieres dividir', 409);
    }
    const otras = vigencias.filter(v => v.id !== idAnterior);
    if (otras.some(v => (hasta === null || v.desde < hasta) && (v.hasta === null || desde < v.hasta))) {
        throw createHttpError('El intervalo se superpone con otra vigencia', 409);
    }
    const propuesta = { id: -1, desde, hasta, ...valores, observacion: anterior?.observacion ?? null };
    const izquierda = operacion === 'dividir' ? { ...anterior, id: -2, hasta: desde } : null;
    const despues = [...otras, ...(izquierda ? [izquierda] : []), propuesta].sort((a, b) => a.desde.localeCompare(b.desde));
    return { operacion, anterior, propuesta, izquierda, despues };
}

function rangoAfectado({ anterior, propuesta, operacion }) {
    if (operacion !== 'corregir') return { desde: propuesta.desde, hasta: propuesta.hasta };
    return {
        desde: anterior.desde < propuesta.desde ? anterior.desde : propuesta.desde,
        hasta: anterior.hasta === null || (propuesta.hasta !== null && anterior.hasta > propuesta.hasta)
            ? anterior.hasta : propuesta.hasta
    };
}

module.exports = { formatoInstante, planificarVigencia, rangoAfectado };
