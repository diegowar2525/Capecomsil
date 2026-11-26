const translateCommonError = (error) => {
    switch (error.code) {
        case "23503":
            return {
                status: 409,
                message: "No se puede completar la operación porque existen registros relacionados o referencias inexistentes."
            };

        case "23505":
            return {
                status: 409,
                message: "Ya existe un registro con los valores proporcionados."
            };

        case "23514":
            return {
                status: 400,
                message: "Los valores proporcionados no cumplen las restricciones del sistema."
            };

        case "23502":
            return {
                status: 400,
                message: "Faltan campos obligatorios."
            };

        case "22003":
            return {
                status: 400,
                message: "Uno de los valores numéricos está fuera del rango permitido."
            };

        case "23P01":
            return {
                status: 409,
                message: "El registro entra en conflicto con otro registro existente."
            };
        case "22P02":
        case "22007":
        case "22008":
        case "22001":
            return {
                status: 400,
                message: "El formato, la fecha o la longitud de un valor no es válido."
            };
        default:
            return null;
    }
};

// Respaldo contextual: solo cuando PostgreSQL identifica una tabla del módulo.
const translateTableError = (error, tables, context) => {
    if (!tables.includes(error.table)) {
        return null;
    }
    const messages = {
        "23503": [409, `No se puede completar la operación de ${context}: existen registros asociados o referencias inexistentes.`],
        "23505": [409, `Ya existe un registro de ${context} con esos valores.`],
        "23514": [400, `Los datos de ${context} no cumplen las restricciones requeridas.`],
        "23502": [400, `Faltan datos obligatorios de ${context}.`],
        "22003": [400, `Un valor numérico de ${context} está fuera del rango permitido.`],
        "23P01": [409, `El registro de ${context} entra en conflicto con otro existente.`],
        "22001": [400, `Un valor de ${context} supera la longitud permitida.`]
    };
    if (!Object.hasOwn(messages, error.code)) {
        return null;
    }
    const [status, message] = messages[error.code];
    return { status, message };
};

module.exports = {
    translateCommonError,
    translateTableError
};
