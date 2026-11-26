const { translateCommonError } = require("./common.errors");

const translators = [
    require("./gasto.errors").translateGastoTriggerError,
    require("./trayecto.errors").translateTrayectoTriggerError,
    require("./factura_proveedor.errors").translateFacturaProveedorTriggerError,
    require("./factura_cliente.errors").translateFacturaClienteTriggerError,
    require("./factura_cliente.errors").translateFacturaClienteAdditionalError,
    require("./seguridad.errors").translateSeguridadAdditionalError,
    require("./inventario.errors").translateInventarioSchemaError,
    require("./mantenimiento.errors").translateMantenimientoSchemaError,
    require("./factura_proveedor.errors").translateFacturaProveedorSchemaError,
    require("./gasto.errors").translateGastoSchemaError,
    require("./factura_cliente.errors").translateFacturaClienteSchemaError,
    require("./costos_viaje.errors").translateCostosViajeSchemaError,
    require("./trayecto.errors").translateTrayectoSchemaError,
    require("./viaje.errors").translateViajeSchemaError,
    require("./liquidacion.errors").translateLiquidacionSchemaError,
    require("./catalogos.errors").translateCatalogosSchemaError,
    require("./banco.errors").translateBancoError,
    require("./marca_modelo.errors").translateMarcaModeloError,
    require("./geografia.errors").translateGeografiaError,
    require("./pago_mantenimiento.errors").translatePagoMantenimientoError,
    require("./factura_cliente.errors").translateFacturaClienteError,
    require("./tarifa_capacidad.errors").translateTarifaCapacidadError,
    require("./liquidacion.errors").translateLiquidacionError,
    require("./gasto.errors").translateGastoError,
    require("./seguimiento_mantenimiento.errors").translateSeguimientoMantenimientoError,
    require("./costos_horarios.errors").translateCostosHorariosError,
    require("./remuneracion.errors").translateRemuneracionError,
    require("./trayecto.errors").translateTrayectoError,
    require("./viaje.errors").translateViajeError,
    require("./tarifa.errors").translateTarifaError,
    require("./producto.errors").translateProductoError,
    require("./factura_proveedor.errors").translateFacturaProveedorError
];

const tableTranslators = [
    require("./banco.errors").translateBancoTableError,
    require("./marca_modelo.errors").translateMarcaModeloTableError,
    require("./geografia.errors").translateGeografiaTableError,
    require("./factura_cliente.errors").translateFacturaClienteTableError,
    require("./factura_proveedor.errors").translateFacturaProveedorTableError,
    require("./gasto.errors").translateGastoTableError,
    require("./liquidacion.errors").translateLiquidacionTableError,
    require("./costos_horarios.errors").translateCostosHorariosTableError,
    require("./seguimiento_mantenimiento.errors").translateSeguimientoMantenimientoTableError,
    require("./remuneracion.errors").translateRemuneracionTableError,
    require("./trayecto.errors").translateTrayectoTableError,
    require("./viaje.errors").translateViajeTableError,
    require("./tarifa.errors").translateTarifaTableError,
    require("./tarifa_capacidad.errors").translateTarifaCapacidadTableError,
    require("./producto.errors").translateProductoTableError,
    require("./catalogos.errors").translateCatalogosTableError,
    require("./inventario.errors").translateInventarioTableError,
    require("./mantenimiento.errors").translateMantenimientoTableError,
    require("./seguridad.errors").translateSeguridadTableError,
    require("./archivos.errors").translateArchivosTableError,
    require("./combustible.errors").translateCombustibleTableError,
    require("./costos_viaje.errors").translateCostosViajeTableError
];

const translateDatabaseError = (error) => {
    for (const translateError of translators) {
        const translatedError = translateError(error);

        if (translatedError) {
            return translatedError;
        }
    }

    for (const translateError of tableTranslators) {
        const translatedError = translateError(error);
        if (translatedError) {
            return translatedError;
        }
    }

    // Traducción genérica de respaldo
    return translateCommonError(error);
};

module.exports = {
    translateDatabaseError
};
