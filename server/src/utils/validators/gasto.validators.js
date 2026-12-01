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
    const origen = data.origen ?? "OPERATIVO";
    if (!["OPERATIVO", "VIATICO", "PEAJE"].includes(origen)) {
        throw createHttpError("Origen del gasto inválido", 400);
    }
    const descripcion = validateOptionalText(data.descripcion, "descripcion");
    if (origen === "OPERATIVO" && !descripcion) throw createHttpError("Describa el gasto adicional", 400);
    const monto = validateDecimal(data.monto, "monto", 12, 2);
    if (/^0+(\.0+)?$/.test(monto)) {
        throw createHttpError("El monto debe ser mayor que cero", 400);
    }
    const id_viaje = optionalId(data.id_viaje);
    if (origen === "OPERATIVO" && id_viaje !== null) {
        throw createHttpError("Los gastos adicionales no se vinculan a viajes", 400);
    }
    const id_viatico_chofer = optionalId(data.id_viatico_chofer);
    if (origen === "VIATICO" && !id_viatico_chofer) {
        throw createHttpError("Seleccione el viático diario del chofer", 400);
    }
    if (id_viatico_chofer && (origen !== "VIATICO" || id_viaje)) {
        throw createHttpError(
            "Un viático diario debe vincularse a id_viatico_chofer sin id_viaje",
            400
        );
    }
    return {
        id_viaje,
        id_viatico_chofer,
        id_vehiculo: optionalId(data.id_vehiculo),
        id_proveedor: optionalId(data.id_proveedor),
        fecha: validateDate(data.fecha),
        origen,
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
    if (query.origen !== undefined && !["OPERATIVO", "PEAJE", "VIATICO", "COMBUSTIBLE", "MANTENIMIENTO"].includes(query.origen)) {
        throw createHttpError("Origen del gasto inválido", 400);
    }
    if ((query.adicionales === 'true' || query.origen === 'OPERATIVO') && query.id_viaje != null) {
        throw createHttpError("Los gastos adicionales no se filtran por viaje", 400);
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
        adicionales: query.adicionales === 'true',
        fecha_desde,
        fecha_hasta,
        estado,
        limit,
        offset,
        id_vehiculo: optionalId(query.id_vehiculo),
        id_viaje: optionalId(query.id_viaje),
        id_proveedor: optionalId(query.id_proveedor),
        id_viatico_chofer: optionalId(query.id_viatico_chofer),
        origen: validateOptionalText(query.origen, "origen", 20)
    };
};

module.exports = {
    validateData,
    validateFiltros
};
