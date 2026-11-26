const { translateTableError } = require("./common.errors");

const translateCostosViajeTableError = (error) => {
    return translateTableError(error, ["costo_viaje", "costo_resolucion", "viatico_chofer"], "costos viaje");
};

const translateCostosViajeSchemaError = (error) => {
    const rules = {
        "fk_costo_viaje": [409, "La referencia no existe o tiene registros asociados."],
        "chk_costo_viaje_valor": [400, "Los valores no cumplen la restricción de costos viaje."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateCostosViajeTableError,
    translateCostosViajeSchemaError
};
