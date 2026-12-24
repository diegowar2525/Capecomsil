const {
    validateId,
    validateDate,
    validateDecimal,
    validateOptionalText
} = require("./common.validators");
const { createHttpError } = require("../errors/http.error");

const optionalId = (value) => {
    return value == null ? null : validateId(value);
};

const validateData = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createHttpError("Los datos del gasto son obligatorios", 400);
    }
    if (data.tipo_gasto !== undefined || data.id_tipo_gasto !== undefined) {
        throw createHttpError("Los gastos ya no utilizan categorías; indique su descripción", 400);
    }
    for (const campo of ['origen','id_viaje','id_viatico_chofer','id_mantenimiento','id_pago_proveedor']) {
        if (data[campo] !== undefined) throw createHttpError('Los gastos adicionales no admiten '+campo,400);
    }
    const descripcion = validateOptionalText(data.descripcion, 'descripcion');
    if (!descripcion) throw createHttpError('Describa el gasto adicional',400);
    const monto = validateDecimal(data.monto,'monto',12,2);
    if (Number(monto)<=0) throw createHttpError('El monto debe ser mayor que cero',400);
    const pagado_por = data.pagado_por === undefined ? 'MECHITA' : data.pagado_por;
    if (!['MECHITA', 'CAPECOMSIL'].includes(pagado_por)) throw createHttpError('Indique quién cubrió el gasto', 400);
    if (pagado_por === 'CAPECOMSIL' && data.recibo_mechita === true) {
        throw createHttpError('Un gasto pagado por Capecomsil no admite un recibo de Mechita', 400);
    }
    return {
        pagado_por,
        id_categoria_gasto: optionalId(data.id_categoria_gasto),
        id_vehiculo: optionalId(data.id_vehiculo),
        id_proveedor: optionalId(data.id_proveedor),
        fecha: validateDate(data.fecha),
        monto,
        descripcion,
        numero_comprobante: validateOptionalText(
            data.numero_comprobante,
            "numero_comprobante",
            100
        ),
        observacion: validateOptionalText(data.observacion, "observacion")
    };
};

const validateFiltros = (query = {}) => {
    if (query.tipo_gasto !== undefined || query.id_tipo_gasto !== undefined) {
        throw createHttpError("Las categorías de gastos ya no se utilizan", 400);
    }
    for (const campo of ['origen','id_viaje','id_viatico_chofer','id_mantenimiento','id_pago_proveedor','adicionales']) {
        if (query[campo] !== undefined) throw createHttpError('Filtro no admitido: '+campo,400);
    }
    const fecha_desde = query.fecha_desde === undefined ? null : validateDate(query.fecha_desde);
    const fecha_hasta = query.fecha_hasta === undefined ? null : validateDate(query.fecha_hasta);
    if (fecha_desde && fecha_hasta && fecha_desde > fecha_hasta) {
        throw createHttpError("Rango de fechas inválido", 400);
    }
    const estado = query.estado ?? null;
    if (estado !== null && !["REGISTRADO", "ANULADO"].includes(estado)) {
        throw createHttpError("Estado inválido", 400);
    }
    const limit = query.limit === undefined ? 50 : validateId(query.limit);
    const offset = query.offset === undefined ? 0 : Number(query.offset);
    if (
        limit > 200 ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        offset > 2147483647 ||
        (query.offset !== undefined &&
            (typeof query.offset !== "string" || !/^\d+$/.test(query.offset)))
    ) {
        throw createHttpError(
            "limit debe estar entre 1 y 200 y offset debe ser un entero no negativo",
            400
        );
    }
    return {
        fecha_desde,
        fecha_hasta,
        estado,
        limit,
        offset,
        id_vehiculo: optionalId(query.id_vehiculo),
        id_proveedor: optionalId(query.id_proveedor),
    };
};

module.exports = {
    validateData,
    validateFiltros
};
