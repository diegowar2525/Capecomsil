const { translateTableError } = require("./common.errors");

const translateFacturaClienteError = (error) => {
    const mensajes = {
        empresa_ruc_key: "Ya existe una empresa con ese RUC",
        gasolinera_id_empresa_fkey: "La empresa no existe o tiene gasolineras asociadas",
        factura_id_empresa_fkey: "La empresa tiene facturas asociadas",
        gasolinera_empresa_facturada: "No se puede cambiar la empresa de una gasolinera con facturas históricas o vigentes",
        factura_cliente_empresa: "Seleccione una empresa activa",
        factura_cliente_historial: "Las facturas solo admiten anulación con motivo",
        factura_cliente_liquidacion: "La factura debe corresponder a una liquidación confirmada y conservar sus importes",
        factura_cliente_cobros: "Anule primero los cobros vigentes de la factura",
        cobro_cliente_historial: "Los cobros solo admiten anulación con motivo",
        cobro_cliente_saldo: "Revise el saldo, la fecha y el estado de la factura",
        factura_liquidacion_vigente: "La liquidación ya tiene una factura vigente",
        factura_numero_factura_key: "El número de factura ya está registrado"
    };
    if (Object.hasOwn(mensajes, error.constraint)) {
        return {
            status: 409,
            message: mensajes[error.constraint]
        };
    }
    if (["factura", "pago"].includes(error.table) && ["23503", "23514"].includes(error.code)) {
        return {
            status: 409,
            message: "Los datos no cumplen las condiciones de facturación o cobro"
        };
    }
    return null;
};

const translateFacturaClienteTableError = (error) => {
    return translateTableError(error, ["factura", "pago", "empresa", "factura_liquidacion"], "facturación o cobro");
};

const translateFacturaClienteSchemaError = (error) => {
    const rules = {
        "chk_factura_valores": [400, "Los valores no cumplen la restricción de factura cliente."],
        "fk_pago_factura": [409, "La referencia no existe o tiene registros asociados."],
        "chk_pago_monto": [400, "Los valores no cumplen la restricción de factura cliente."],
        "chk_factura_proveedor_estado": [400, "Los valores no cumplen la restricción de factura cliente."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

const translateFacturaClienteAdditionalError = (error) => {
    const rules = {
        "factura_estado_cliente": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "factura_vencimiento": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "factura_neto": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "pago_estado_cliente": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "factura_origen_historico": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "factura_saldo_previo": [400, "Los valores no cumplen la restricción de otras restricciones."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

const translateFacturaClienteTriggerError = (error) => {
    const messages = ["Estado histórico inválido", "Un documento histórico no admite liquidaciones"];
    if (error.constraint || !["23514", "23503"].includes(error.code) || !messages.includes(error.message)) {
        return null;
    }
    return {
        status: 409,
        message: error.message
    };
};

module.exports = {
    translateFacturaClienteError,
    translateFacturaClienteTableError,
    translateFacturaClienteSchemaError,
    translateFacturaClienteAdditionalError,
    translateFacturaClienteTriggerError
};
