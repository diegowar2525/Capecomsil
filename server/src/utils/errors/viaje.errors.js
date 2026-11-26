const { translateTableError } = require("./common.errors");

const translateViajeError = (error) => {
    if (error.code === "23503" && error.table === "tramo_viaje") {
        return {
            status: 400,
            message: "El terminal o la gasolinera de un tramo no existe"
        };
    }
    if (error.code === "23514") {
        const mensajes = {
            trayecto_activo: "El trayecto está inactivo",
            tramo_kilometros_historial: "Los kilómetros históricos no se modifican manualmente",
            viaje_recorrido: "El recorrido debe contener tramos continuos y consecutivos desde 1",
            viaje_recorrido_entregas: "El recorrido debe visitar el terminal antes de cada entrega",
            chk_viaje_fechas: "La fecha de fin no puede ser anterior al inicio"
        };
        if (Object.hasOwn(mensajes, error.constraint)) {
            return {
                status: 400,
                message: mensajes[error.constraint]
            };
        }
    }
    return null;
};

const translateViajeTableError = (error) => {
    return translateTableError(error, ["viaje", "tramo_viaje", "detalle_viaje", "viaje_historial"], "viaje o tramo");
};

const translateViajeSchemaError = (error) => {
    const rules = {
        "chk_viaje_estado": [400, "Los valores no cumplen la restricción de viaje."],
        "fk_viaje_vehiculo": [409, "La referencia no existe o tiene registros asociados."],
        "fk_viaje_chofer": [409, "La referencia no existe o tiene registros asociados."],
        "uq_tramo_viaje_orden": [409, "Ya existe un registro con esos valores."],
        "fk_detalle_viaje_viaje": [409, "La referencia no existe o tiene registros asociados."],
        "fk_detalle_viaje_producto": [409, "La referencia no existe o tiene registros asociados."],
        "chk_detalle_viaje_valores": [400, "Los valores no cumplen la restricción de viaje."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateViajeError,
    translateViajeTableError,
    translateViajeSchemaError
};
