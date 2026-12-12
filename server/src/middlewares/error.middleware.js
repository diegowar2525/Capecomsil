const { translateDatabaseError } = require("../utils/errors");

const errorHandler = (error, req, res, next) => {
    // Los errores del parser JSON pueden contener el cuerpo con credenciales.
    // No registrar el objeto completo, mensajes con fragmentos de entrada ni SQL.
    console.error("Error de petición", {
        name: error.name,
        code: error.code,
        status: error.status || 500
    });

    if (res.headersSent) {
        return next(error);
    }

    const deletionMessages = {
        fk_movimiento_producto: 'No puedes eliminar este producto porque tiene movimientos de inventario.',
        fk_detalle_factura_proveedor_producto: 'No puedes eliminar este producto porque está incluido en facturas de proveedores.',
        fk_detalle_mantenimiento_producto: 'No puedes eliminar este producto porque se ha utilizado en mantenimientos.',
        fk_producto_categoria: 'No puedes eliminar esta categoría porque tiene productos asociados.'
    };
    const translatedError = req.method === 'DELETE' && error.code === '23503'
        ? { status: 409, message: deletionMessages[error.constraint] ?? 'No puedes eliminar este registro porque está asociado a otros registros.' }
        : translateDatabaseError(error);
    const status = error.status || translatedError?.status || 500;
    let message = "Error interno del servidor";

    if (error.status && status < 500) {
        message = error.message;
    } else if (translatedError) {
        message = translatedError.message;
    }

    const retryAfter = status === 429 && Number.isInteger(error.retryAfter) && error.retryAfter > 0
        ? error.retryAfter : undefined;
    if (retryAfter) res.set('Retry-After', String(retryAfter));
    res.status(status).json({
        ...(status < 500 && error.publicCode ? { code: error.publicCode, field: error.field } : {}),
        ...(status === 409 && error.configuracionTarifa ? { configuracion_tarifa: error.configuracionTarifa } : {}),
        ...(retryAfter ? { retry_after: retryAfter } : {}),
        message
    });
};

module.exports = errorHandler;
