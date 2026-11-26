const { translateTableError } = require("./common.errors");

const translateMantenimientoTableError = (error) => {
    return translateTableError(error, ["mantenimiento", "detalle_mantenimiento", "mantenimiento_historial"], "mantenimiento");
};

const translateMantenimientoSchemaError = (error) => {
    const rules = {
        "fk_mantenimiento_vehiculo": [409, "La referencia no existe o tiene registros asociados."],
        "fk_mantenimiento_proveedor": [409, "La referencia no existe o tiene registros asociados."],
        "chk_mantenimiento_monto": [400, "Los valores no cumplen la restricción de mantenimiento."],
        "fk_detalle_mantenimiento_mantenimiento": [409, "La referencia no existe o tiene registros asociados."],
        "chk_detalle_mantenimiento_cantidad": [400, "Los valores no cumplen la restricción de mantenimiento."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateMantenimientoTableError,
    translateMantenimientoSchemaError
};
