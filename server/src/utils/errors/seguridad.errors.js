const { translateTableError } = require("./common.errors");

const translateSeguridadTableError = (error) => {
    return translateTableError(error, ["rol", "permiso", "rol_permiso", "usuario", "sesion", "autenticacion_intento", "usuario_historial"], "seguridad");
};

const translateSeguridadAdditionalError = (error) => {
    const rules = {
        "rol_codigo": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "rol_nombre": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "permiso_codigo": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "permiso_nombres": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "usuario_nombre_usuario": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "usuario_nombre": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "usuario_password_hash": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "usuario_fechas": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "sesion_token_hash": [400, "Los valores no cumplen la restricción de otras restricciones."],
        "sesion_fechas": [400, "Los valores no cumplen la restricción de otras restricciones."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateSeguridadTableError,
    translateSeguridadAdditionalError
};
