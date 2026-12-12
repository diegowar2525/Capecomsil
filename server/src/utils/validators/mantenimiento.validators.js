const { createHttpError } = require("../errors/http.error");
const { validatePlanesCumplidos } = require("./plan_mantenimiento.validators");
const {
    validateId,
    validateDate,
    validateDecimal,
    validateOptionalText
} = require("./common.validators");

const validateData = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createHttpError("Los datos del mantenimiento son obligatorios", 400);
    }
    if (!["PREVENTIVO", "CORRECTIVO"].includes(data.clase)) {
        throw createHttpError("Seleccione preventivo o correctivo / reparación", 400);
    }
    const id_vehiculo = validateId(data.id_vehiculo);
    const id_proveedor = data.id_proveedor == null ? null : validateId(data.id_proveedor);
    if (data.id_factura_proveedor != null && id_proveedor === null) {
        throw createHttpError("Seleccione el proveedor de la factura del taller", 400);
    }
    if (data.fecha_fin !== undefined || data.fecha !== undefined) {
        throw createHttpError("Use únicamente fecha_inicio con formato YYYY-MM-DD", 400);
    }
    const fecha_inicio = validateDate(data.fecha_inicio);
    if (typeof data.tipo !== "string" || !data.tipo.trim() || data.tipo.trim().length > 100) {
        throw createHttpError(
            "El tipo de mantenimiento es obligatorio y admite máximo 100 caracteres",
            400
        );
    }
    if (data.detalles !== undefined && (!Array.isArray(data.detalles) || data.detalles.length)) {
        throw createHttpError("Los materiales se registran mediante movimientos manuales de inventario o en la factura", 400);
    }
    const detalles = [];
    const planes_cumplidos = validatePlanesCumplidos(data.planes_cumplidos);
    if (planes_cumplidos.length && data.clase !== "PREVENTIVO") {
        throw createHttpError("Solo los trabajos preventivos pueden cumplir planes de mantenimiento", 400);
    }
    return {
        clase: data.clase,
        numero_comprobante: validateOptionalText(data.numero_comprobante, "numero_comprobante", 100),
        id_factura_proveedor: data.id_factura_proveedor == null ? null : validateId(data.id_factura_proveedor),
        planes_cumplidos,
        id_vehiculo,
        id_proveedor,
        fecha_inicio,
        tipo: data.tipo.trim(),
        ...(data.id_tipo_trabajo_mantenimiento != null
            ? { id_tipo_trabajo_mantenimiento: validateId(data.id_tipo_trabajo_mantenimiento) } : {}),
        monto: validateDecimal(data.monto, "monto", 12, 2),
        descripcion: validateOptionalText(data.descripcion, "descripcion"),
        observacion: validateOptionalText(data.observacion, "observacion"),
        detalles
    };
};

module.exports = { validateData };
