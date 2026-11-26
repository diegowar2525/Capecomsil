const { translateTableError } = require("./common.errors");

const translateCatalogosTableError = (error) => {
    return translateTableError(error, ["terminal", "vehiculo", "chofer", "gasolinera", "proveedor", "producto_transportado"], "catalogos");
};

const translateCatalogosSchemaError = (error) => {
    const rules = {
        "vehiculo_chofer_habitual_fk": [409, "El chofer no existe o está asignado a un vehículo. Revise la asignación antes de eliminarlo."],
        "vehiculo_chofer_habitual_activo": [400, "Seleccione un chofer habitual activo o deje la asignación vacía."],
        "vehiculo_inicio_control": [400, "Los valores no cumplen la restricción de catalogos."],
        "chk_vehiculo_capacidad": [400, "La capacidad de transporte debe ser mayor que cero."],
        "vehiculo_capacidad_transporte_valida": [400, "La capacidad de transporte debe ser un número positivo válido."],
        "vehiculo_capacidad_combustible_positiva": [400, "La capacidad de combustible debe ser mayor que cero."],
        "vehiculo_combustible_saldo": [409, "La capacidad del tanque no puede ser menor que el combustible disponible ni quedar vacía. Registre primero el nivel real si necesita corregirlo."],
        "combustible_nivel_capacidad": [400, "El nivel debe estar entre cero y la capacidad del tanque de combustible configurado."],
        "combustible_saldo_inicial_no_negativo": [400, "El saldo inicial de combustible no puede ser negativo."],
        "chk_vehiculo_anio": [400, "Los valores no cumplen la restricción de catalogos."],
        "chk_chofer_tipo_remuneracion": [400, "Los valores no cumplen la restricción de catalogos."],
        "producto_transportado_unidad_galon": [400, "Los valores no cumplen la restricción de catalogos."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateCatalogosTableError,
    translateCatalogosSchemaError
};
