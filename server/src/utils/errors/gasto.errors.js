const { translateTableError } = require("./common.errors");

const translateGastoError = (error) => {
    if (["gasto", "abastecimiento_combustible"].includes(error.table)) {
        if (error.code === "23503") {
            return {
                status: 409,
                message: "El gasto o abastecimiento tiene referencias inexistentes o conserva historial relacionado"
            };
        }
        if (error.code === "23505") {
            return {
                status: 409,
                message: "El gasto ya está asociado a un abastecimiento"
            };
        }
        if (["23514", "23502", "22003"].includes(error.code)) {
            return {
                status: 400,
                message: "Valores del gasto o abastecimiento inválidos"
            };
        }
    }
    return null;
};

const translateGastoTableError = (error) => {
    return translateTableError(error, ["gasto", "abastecimiento_combustible", "tipo_gasto"], "gasto o abastecimiento");
};

const translateGastoSchemaError = (error) => {
    const rules = {
        "fk_gasto_viaje": [409, "La referencia no existe o tiene registros asociados."],
        "fk_gasto_vehiculo": [409, "La referencia no existe o tiene registros asociados."],
        "fk_gasto_proveedor": [409, "La referencia no existe o tiene registros asociados."],
        "chk_gasto_monto": [400, "Los valores no cumplen la restricción de gasto."],
        "gasto_tipo_gasto_fkey": [409, "La referencia no existe o tiene registros asociados."],
        "gasto_origen": [400, "Los valores no cumplen la restricción de gasto."],
        "gasto_tipo_operativo": [400, "Los valores no cumplen la restricción de gasto."],
        "gasto_viatico_origen": [400, "Los valores no cumplen la restricción de gasto."],
        "gasto_mantenimiento_origen": [400, "Los valores no cumplen la restricción de gasto."],
        "gasto_pago_origen": [400, "Los valores no cumplen la restricción de gasto."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

const translateGastoTriggerError = (error) => {
    const messages = ["Anule primero el abastecimiento asociado"];
    if (error.constraint || !["23514", "23503"].includes(error.code) || !messages.includes(error.message)) {
        return null;
    }
    return {
        status: 409,
        message: error.message
    };
};

module.exports = {
    translateGastoError,
    translateGastoTableError,
    translateGastoSchemaError,
    translateGastoTriggerError
};
