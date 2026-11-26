const { translateTableError } = require("./common.errors");

const translateTrayectoError = (error) => {
    if (error.code === "23503" && error.constraint === "tramo_viaje_id_trayecto_fkey") {
        return {
            status: 409,
            message: "El trayecto tiene historial y no puede eliminarse; puede inactivarlo"
        };
    }
    if (error.code === "23503" && error.table === "trayecto") {
        return {
            status: 400,
            message: "El terminal o la gasolinera del trayecto no existe"
        };
    }
    if (error.code === "23514" && error.constraint === "trayecto_historial") {
        return {
            status: 409,
            message: "No se pueden cambiar las ubicaciones de un trayecto utilizado"
        };
    }
    return null;
};

const translateTrayectoTableError = (error) => {
    return translateTableError(error, ["trayecto"], "trayecto");
};

const translateTrayectoSchemaError = (error) => {
    const rules = {
        "chk_trayecto_origen": [400, "Los valores no cumplen la restricción de trayecto."],
        "chk_trayecto_destino": [400, "Los valores no cumplen la restricción de trayecto."],
        "chk_trayecto_distinto": [400, "Los valores no cumplen la restricción de trayecto."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

const translateTrayectoTriggerError = (error) => {
    const messages = ["El terminal o la gasolinera del trayecto no existe"];
    if (error.constraint || !["23514", "23503"].includes(error.code) || !messages.includes(error.message)) {
        return null;
    }
    return {
        status: 409,
        message: error.message
    };
};

module.exports = {
    translateTrayectoError,
    translateTrayectoTableError,
    translateTrayectoSchemaError,
    translateTrayectoTriggerError
};
