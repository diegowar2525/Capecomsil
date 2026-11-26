const { translateTableError } = require("./common.errors");

const translateCombustibleTableError = (error) => {
    return translateTableError(error, ["abastecimiento_factura", "combustible_control", "combustible_ajuste"], "combustible");
};

module.exports = {
    translateCombustibleTableError
};
