const {
    validateId,
    validateDecimal,
    validateOptionalText
} = require("./common.validators");
const { createHttpError } = require("../errors/http.error");

const validateConfiguracion = (data) => {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createHttpError("Datos obligatorios", 400);
    }
    const id_trayecto = validateId(data.id_trayecto);
    const importe = validateDecimal(data.importe, "importe", 10, 2);
    return {
        id_trayecto,
        importe,
        observacion: validateOptionalText(data.observacion, "observacion")
    };
};

module.exports = {
    validateConfiguracion
};
