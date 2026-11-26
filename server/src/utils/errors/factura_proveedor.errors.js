const { translateTableError } = require("./common.errors");

const translateFacturaProveedorError = (error) => {
    if (error.code === "23505" && error.constraint === "uq_factura_proveedor_numero") {
        return {
            status: 409,
            message: "Ya existe una factura con ese número para el proveedor"
        };
    }
    if (error.code === "23514" && ["chk_factura_proveedor_monto", "chk_detalle_factura_proveedor_valores", "chk_detalle_factura_concepto", "chk_detalle_factura_descripcion"].includes(error.constraint)) {
        return {
            status: 400,
            message: "Los conceptos o importes de la factura no son válidos; revise descuentos, cantidades e impuestos"
        };
    }
    return null;
};

const translateFacturaProveedorTableError = (error) => {
    return translateTableError(error, ["factura_proveedor", "detalle_factura_proveedor", "pago_proveedor"], "factura de proveedor");
};

const translateFacturaProveedorSchemaError = (error) => {
    const rules = {
        "fk_factura_proveedor_proveedor": [409, "La referencia no existe o tiene registros asociados."],
        "fk_detalle_factura_proveedor_factura": [409, "La referencia no existe o tiene registros asociados."],
        "chk_pago_proveedor_estado": [400, "Los valores no cumplen la restricción de factura proveedor."],
        "chk_pago_proveedor_anulacion": [400, "Los valores no cumplen la restricción de factura proveedor."],
        "fk_pago_proveedor_factura": [409, "La referencia no existe o tiene registros asociados."],
        "chk_pago_proveedor_monto": [400, "Los valores no cumplen la restricción de factura proveedor."],
        "factura_proveedor_origen_historico": [400, "Los valores no cumplen la restricción de factura proveedor."],
        "factura_proveedor_saldo_previo": [400, "Los valores no cumplen la restricción de factura proveedor."],
        "factura_proveedor_desglose": [400, "Los valores no cumplen la restricción de factura proveedor."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

const translateFacturaProveedorTriggerError = (error) => {
    const messages = ["El documento histórico se conserva", "Documento histórico inmutable o con pagos previos/vigentes", "Un documento histórico no admite detalles inventados ni recepciones", "Pago fuera del período o saldo histórico"];
    if (error.constraint || !["23514", "23503"].includes(error.code) || !messages.includes(error.message)) {
        return null;
    }
    return {
        status: 409,
        message: error.message
    };
};

module.exports = {
    translateFacturaProveedorError,
    translateFacturaProveedorTableError,
    translateFacturaProveedorSchemaError,
    translateFacturaProveedorTriggerError
};
