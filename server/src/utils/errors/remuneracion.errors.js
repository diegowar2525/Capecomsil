const { translateTableError } = require("./common.errors");

const translateRemuneracionError = (error) => {
    if (error.constraint === "configuracion_remuneracion_vigencia_instante") {
        return { status: 409, message: "Las vigencias de remuneración no pueden superponerse" };
    }
    if (error.constraint?.startsWith("remuneracion_")) {
        if (error.constraint === "remuneracion_vigencias") {
            return {
                status: 409,
                message: "Las vigencias de remuneración no pueden superponerse"
            };
        }
        return { status: error.constraint === "remuneracion_chofer_invalido" ? 400 : 409, message: error.message };
    }
    if (error.constraint === "feriado_fecha_key") {
        return {
            status: 409,
            message: "Ya existe un feriado en esa fecha"
        };
    }
    if (error.code === "23503" && error.table === "remuneracion_chofer") {
        return {
            status: 409,
            message: "El registro está utilizado en remuneraciones y no se puede eliminar"
        };
    }
    return null;
};

const translateRemuneracionTableError = (error) => {
    return translateTableError(error, ["remuneracion_chofer", "feriado", "configuracion_remuneracion"], "remuneración o feriado");
};

module.exports = {
    translateRemuneracionError,
    translateRemuneracionTableError
};
