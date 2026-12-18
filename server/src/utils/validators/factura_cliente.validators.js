const { validateId, validateDate, validateOptionalText, validateDecimal } = require("./common.validators");
const { createHttpError } = require("../errors/http.error");

const validateCampos = (data, campos) => {
    if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(key => !campos.includes(key))) {
        throw createHttpError("Campos no admitidos", 400);
    }
};
const validateData = (data) => {
    validateCampos(data, ["id_empresa", "id_liquidaciones", "numero_factura", "fecha_emision", "fecha_vencimiento", "observacion", "renglones", "total_declarado"]);
    const numero_factura = validateOptionalText(data.numero_factura, "numero_factura", 50);
    if (!numero_factura) {
        throw createHttpError("El número de factura es obligatorio", 400);
    }
    const fecha_emision = validateDate(data.fecha_emision);
    const fecha_vencimiento = data.fecha_vencimiento == null || data.fecha_vencimiento === "" ? null : validateDate(data.fecha_vencimiento);
    if (fecha_vencimiento && fecha_vencimiento < fecha_emision) {
        throw createHttpError("El vencimiento no puede preceder a la emisión", 400);
    }
    const renglones = data.renglones === undefined ? null : validarRenglones(data.renglones);
    const ids = renglones ? renglones.flatMap(r => r.id_liquidacion == null ? [] : [r.id_liquidacion]) : data.id_liquidaciones;
    if (!Array.isArray(ids) || (!renglones && !ids.length) || ids.length > 200) {
        throw createHttpError("Seleccione entre 1 y 200 liquidaciones", 400);
    }
    const id_liquidaciones = ids.map(validateId);
    if (new Set(id_liquidaciones).size !== id_liquidaciones.length) throw createHttpError("No repita liquidaciones", 400);
    return { id_empresa: validateId(data.id_empresa), id_liquidaciones, numero_factura, fecha_emision, fecha_vencimiento,
        observacion: validateOptionalText(data.observacion, "observacion"), renglones,
        total_declarado: renglones ? validateDecimal(data.total_declarado, "total de la factura", 12, 2) : null };
};
function validarRenglones(renglones) {
    if (!Array.isArray(renglones) || !renglones.length || renglones.length > 200) {
        throw createHttpError("Ingrese entre 1 y 200 renglones", 400);
    }
    return renglones.map(r => {
        validateCampos(r, ["id_liquidacion", "mes_desde", "mes_hasta", "concepto", "importe", "respaldo", "terminal", "galones", "tarifa"]);
        const mes_desde = validateDate(r.mes_desde);
        const mes_hasta = r.mes_hasta ? validateDate(r.mes_hasta) : mes_desde;
        if (!mes_desde.endsWith("-01") || !mes_hasta.endsWith("-01") || mes_desde > mes_hasta) {
            throw createHttpError("Período de servicio inválido", 400);
        }
        const id_liquidacion = r.id_liquidacion == null || r.id_liquidacion === "" ? null : validateId(r.id_liquidacion);
        const concepto = validateOptionalText(r.concepto, "concepto", 180);
        const respaldo = validateOptionalText(r.respaldo, "respaldo", 500);
        const importe = validateDecimal(r.importe, "importe del renglón", 12, 2);
        if (!concepto || Number(importe) <= 0 || (!id_liquidacion && !respaldo)) {
            throw createHttpError("Indique el concepto, un importe positivo y el respaldo si falta la liquidación", 400);
        }
        return { id_liquidacion, mes_desde, mes_hasta, concepto, importe, respaldo,
            terminal: validateOptionalText(r.terminal, "terminal", 120),
            galones: r.galones == null || r.galones === "" ? null : validateDecimal(r.galones, "galones", 12, 2),
            tarifa: r.tarifa == null || r.tarifa === "" ? null : validateDecimal(r.tarifa, "tarifa", 8, 4) };
    });
}
const validateAnulacion = (data) => {
    validateCampos(data, ["motivo"]);
    const motivo = validateOptionalText(data.motivo, "motivo", 150);
    if (!motivo) {
        throw createHttpError("Indique el motivo de anulación", 400);
    }
    return { motivo };
};
const validateFiltros = (query = {}, cobros = false) => {
    const campos = ["id_empresa", "id_gasolinera", "fecha_desde", "fecha_hasta", "estado", "limit", "offset", ...(cobros ? ["id_factura"] : ["id_liquidacion", "estado_cobro"])];
    validateCampos(query, campos);
    const result = {};
    for (const key of campos.filter(key => key.startsWith("id_"))) {
        result[key] = query[key] === undefined ? null : validateId(query[key]);
    }
    for (const key of ["fecha_desde", "fecha_hasta"]) {
        result[key] = query[key] === undefined ? null : validateDate(query[key]);
    }
    if (result.fecha_desde && result.fecha_hasta && result.fecha_desde > result.fecha_hasta) {
        throw createHttpError("Rango de fechas inválido", 400);
    }
    result.estado = query.estado ?? null;
    if (result.estado !== null && !(cobros ? ["REGISTRADO", "ANULADO"] : ["REGISTRADA", "ANULADA"]).includes(result.estado)) {
        throw createHttpError("Estado inválido", 400);
    }
    result.estado_cobro = query.estado_cobro ?? null;
    if (result.estado_cobro !== null && !["PENDIENTE", "PARCIAL", "COBRADA", "ANULADA", "LIQUIDADA_POR_AJUSTE"].includes(result.estado_cobro)) {
        throw createHttpError("Estado de cobro inválido", 400);
    }
    result.limit = query.limit === undefined ? 50 : validateId(query.limit);
    result.offset = query.offset === undefined ? 0 : Number(query.offset);
    if (result.limit > 200 || (query.offset !== undefined && (typeof query.offset !== "string" || !/^\d+$/.test(query.offset))) || !Number.isSafeInteger(result.offset) || result.offset < 0 || result.offset > 2147483647) {
        throw createHttpError("Paginación inválida", 400);
    }
    return result;
};
module.exports = { validateCampos, validateData, validateAnulacion, validateFiltros };
