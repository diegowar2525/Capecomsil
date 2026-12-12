const costoModel = require("../models/costo_viaje.model");
const configuracionModel = require("../models/configuracion_combustible.model");
const { createHttpError } = require("../utils/errors/http.error");

// Participa en la transacción abierta por viajes; no confirma ni libera el client.
const crearAutomaticos = async (client, idViaje, fecha, anterior = null, conservarPeajeCero = false) => {
    const { rows } = await client.query(`SELECT COALESCE(instante_configuracion, instante_para_fecha(fecha_inicio))::text AS instante
        FROM viaje WHERE id_viaje=$1`, [idViaje]);
    const config = anterior ? {
        id_configuracion_combustible: anterior.id_configuracion_combustible,
        consumo_galones_km: anterior.consumo_galones_km_aplicado,
        precio_por_galon: anterior.precio_por_galon_aplicado
    } : await configuracionModel.findVigenteForShare(client, rows[0].instante);
    if (!config) {
        throw createHttpError(
            "No existe configuración de combustible vigente para la fecha del viaje",
            409
        );
    }
    await costoModel.createCombustible(client, idViaje, config);
    if (conservarPeajeCero) await costoModel.createPeaje(client, idViaje, true);
    else await costoModel.createPeaje(client, idViaje);
};

module.exports = {
    crearAutomaticos
};
