const costoModel = require("../models/costo_viaje.model");
const configuracionModel = require("../models/configuracion_combustible.model");
const { createHttpError } = require("../utils/errors/http.error");
const { validateDate, validateId } = require("../utils/validators/common.validators");
const { validateTramos } = require("../utils/validators/tramo_viaje.validators");
const { instanteParaFecha } = require("../utils/vigencias");
const { saldoParaViaje } = require("./control_combustible.service");
const viaticos = require("./viaticos_chofer.service");
const viajeModel = require("../models/viaje.model");
const pool = require("../config/database");

const configuracionAplicada = anterior => ({
    id_configuracion_combustible: anterior.id_configuracion_combustible,
    consumo_galones_km: anterior.consumo_galones_km_aplicado,
    precio_por_galon: anterior.precio_por_galon_aplicado
});

// Participa en la transacción abierta por viajes; no confirma ni libera el client.
const crearAutomaticos = async (client, idViaje, fecha, anterior = null, conservarPeajeCero = false) => {
    const { rows } = await client.query(`SELECT COALESCE(instante_configuracion, instante_para_fecha(fecha_inicio))::text AS instante
        FROM viaje WHERE id_viaje=$1`, [idViaje]);
    const config = anterior ? configuracionAplicada(anterior) : await configuracionModel.findVigenteForShare(client, rows[0].instante);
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

const estimar = async (data, id, incluirSaldo) => {
    const fecha = validateDate(data?.fecha_inicio);
    const idVehiculo = validateId(data.id_vehiculo);
    if (!Array.isArray(data.tramos)) throw createHttpError('Indique los tramos del viaje', 400);
    const tramos = data.tramos.length ? validateTramos(data.tramos).map(tramo => tramo.id_trayecto) : [];
    const idViaje = id == null ? null : validateId(id);
    const viaje = idViaje == null ? null : await viajeModel.findById(idViaje);
    if (idViaje != null && !viaje) throw createHttpError('Viaje no encontrado', 404);
    const tanque = incluirSaldo ? await saldoParaViaje(pool, idVehiculo, fecha, idViaje) : null;
    if (!tramos.length) return { tanque, recorrido: null };
    const mismaFecha = viaje?.fecha_inicio === fecha;
    const instante = (mismaFecha ? viaje.instante_configuracion : null) ?? await instanteParaFecha(pool, fecha);
    const anterior = mismaFecha && (await costoModel.findByViaje(idViaje)).find(costo => costo.tipo_costo === 'COMBUSTIBLE');
    const config = anterior ? configuracionAplicada(anterior) : await configuracionModel.findVigenteForShare(pool, instante, false);
    const idChofer = data.id_chofer == null ? null : validateId(data.id_chofer);
    if (data.id_gasolineras != null && !Array.isArray(data.id_gasolineras)) {
        throw createHttpError('Indique las gasolineras de las entregas', 400);
    }
    const gasolineras = (data.id_gasolineras ?? []).map(validateId);
    const viatico = idChofer && gasolineras.length ? await viaticos.estimar(pool, idChofer, fecha,
        { idViaje, instante, tramos, gasolineras }) : null;
    const recorrido = await costoModel.estimarRecorrido(pool, tramos, instante, idViaje, mismaFecha, config, viatico);
    if (recorrido.tramos !== tramos.length) throw createHttpError('El recorrido incluye trayectos no disponibles', 409);
    return { tanque, recorrido };
};

module.exports = {
    crearAutomaticos,
    estimar
};
