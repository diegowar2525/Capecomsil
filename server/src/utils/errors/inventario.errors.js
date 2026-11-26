const { translateTableError } = require("./common.errors");

const translateInventarioTableError = (error) => {
    return translateTableError(error, ["movimiento_inventario", "recepcion_compra", "detalle_recepcion_compra"], "inventario");
};

const translateInventarioSchemaError = (error) => {
    const rules = {
        "fk_recepcion_factura_proveedor": [409, "La referencia no existe o tiene registros asociados."],
        "chk_recepcion_estado": [400, "Los valores no cumplen la restricción de inventario."],
        "fk_detalle_recepcion_cabecera": [409, "La referencia no existe o tiene registros asociados."],
        "fk_detalle_recepcion_factura": [409, "La referencia no existe o tiene registros asociados."],
        "uq_recepcion_detalle_factura": [409, "Ya existe un registro con esos valores."],
        "chk_detalle_recepcion_cantidad": [400, "Los valores no cumplen la restricción de inventario."],
        "chk_movimiento_tipo": [400, "Los valores no cumplen la restricción de inventario."],
        "chk_movimiento_cantidad": [400, "Los valores no cumplen la restricción de inventario."],
        "fk_movimiento_recepcion": [409, "La referencia no existe o tiene registros asociados."],
        "fk_movimiento_mantenimiento": [409, "La referencia no existe o tiene registros asociados."],
        "fk_movimiento_revertido": [409, "La referencia no existe o tiene registros asociados."],
        "uq_movimiento_recepcion": [409, "Ya existe un registro con esos valores."],
        "uq_movimiento_mantenimiento": [409, "Ya existe un registro con esos valores."],
        "uq_movimiento_revertido": [409, "Ya existe un registro con esos valores."],
        "chk_movimiento_un_origen": [400, "Los valores no cumplen la restricción de inventario."],
        "chk_movimiento_origen_tipo": [400, "Los valores no cumplen la restricción de inventario."],
        "chk_movimiento_no_autorreversion": [400, "Los valores no cumplen la restricción de inventario."]
    };
    if (!Object.hasOwn(rules, error.constraint)) {
        return null;
    }
    const [status, message] = rules[error.constraint];
    return { status, message };
};

module.exports = {
    translateInventarioTableError,
    translateInventarioSchemaError
};
