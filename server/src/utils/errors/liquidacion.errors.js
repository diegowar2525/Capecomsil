const { translateTableError } = require("./common.errors");

const translateLiquidacionError = (error) => {
    if (error.constraint?.startsWith("liquidacion_") || error.constraint?.startsWith("chk_liquidacion_")) {
        return {
            status: 409,
            message: "La liquidación o sus entregas no cumplen las condiciones requeridas"
        };
    }
    if (["liquidacion", "detalle_liquidacion"].includes(error.table)) {
        if (error.code === "23503") {
            return {
                status: 409,
                message: "La liquidación tiene referencias inexistentes o relacionadas con su historial"
            };
        }
        if (error.code === "23505") {
            return {
                status: 409,
                message: "La entrega ya está incluida en la liquidación"
            };
        }
    }
    return null;
};

const translateLiquidacionTableError = (error) => {
    return translateTableError(error, ["liquidacion", "detalle_liquidacion", "liquidacion_estado_historial"], "liquidación");
};

const translateLiquidacionSchemaError = (error) => {
    const rules = {
        "fk_liquidacion_gasolinera": [409, "La referencia no existe o tiene registros asociados."],
        "detalle_liquidacion_entrega_unica": [409, "Ya existe un registro con esos valores."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateLiquidacionError,
    translateLiquidacionTableError,
    translateLiquidacionSchemaError
};
