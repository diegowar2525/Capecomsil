const { createHttpError } = require("../errors/http.error");
const { validateImagenUrl, validateDate } = require("./common.validators");

const validarPeriodosAdicionales = (periodos, finInicial) => {
    if (!Array.isArray(periodos)) throw createHttpError('Los períodos adicionales deben ser una lista.', 400);
    const ordenados = periodos.map(periodo => {
        const fecha_inicio = validateDate(periodo?.fecha_inicio);
        const fecha_fin = periodo.fecha_fin == null ? null : validateDate(periodo.fecha_fin);
        if (fecha_fin && fecha_fin < fecha_inicio) {
            throw createHttpError('La fecha de fin debe ser igual o posterior al inicio de trabajo.', 400);
        }
        return { fecha_inicio, fecha_fin };
    }).sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    let finAnterior = finInicial;
    for (const periodo of ordenados) {
        if (!finAnterior || periodo.fecha_inicio <= finAnterior) {
            throw createHttpError('Cierra el período anterior antes de iniciar otro. Las fechas no pueden coincidir.', 400);
        }
        finAnterior = periodo.fecha_fin;
    }
    return ordenados;
};

const validateData = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createHttpError("Los datos del chofer son obligatorios", 400);
    }
    const { nombre, cedula, telefono, tipo_remuneracion, estado } = data;
    if (
        typeof nombre !== "string" ||
        !nombre.trim() ||
        typeof tipo_remuneracion !== "string" ||
        !tipo_remuneracion.trim()
    ) {
        throw createHttpError("Nombre y tipo de remuneración son obligatorios.", 400);
    }
    if (cedula != null && typeof cedula !== "string") {
        throw createHttpError("La cédula debe ser texto.", 400);
    }
    const tipoRemuneracionValidado = tipo_remuneracion.trim().toUpperCase();
    if (!["DIARIO_FIJO", "DIA_TRABAJADO"].includes(tipoRemuneracionValidado)) {
        throw createHttpError("El tipo de remuneración debe ser DIARIO_FIJO o DIA_TRABAJADO.", 400);
    }
    if (telefono !== undefined && telefono !== null && typeof telefono !== "string") {
        throw createHttpError("El teléfono debe ser texto.", 400);
    }
    if (estado !== undefined && typeof estado !== "boolean") {
        throw createHttpError("El estado debe ser true o false.", 400);
    }
    const fecha_inicio_trabajo = data.fecha_inicio_trabajo == null ? null : validateDate(data.fecha_inicio_trabajo);
    const fecha_fin_trabajo = data.fecha_fin_trabajo == null ? null : validateDate(data.fecha_fin_trabajo);
    if (fecha_fin_trabajo && (!fecha_inicio_trabajo || fecha_fin_trabajo < fecha_inicio_trabajo)) {
        throw createHttpError('La fecha de fin debe ser igual o posterior al inicio de trabajo.', 400);
    }
    return {
        fecha_inicio_trabajo,
        fecha_fin_trabajo,
        imagen_url: validateImagenUrl(data.imagen_url),
        nombre: nombre.trim(),
        cedula: cedula?.trim() || null,
        telefono: telefono?.trim() || null,
        tipo_remuneracion: tipoRemuneracionValidado,
        estado: estado ?? true
    };
};

module.exports = {
    validateData,
    validarPeriodosAdicionales
};
