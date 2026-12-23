const viaticoModel = require("../models/viatico_chofer.model");
const configuracionModel = require("../models/configuracion_viatico.model");
const viajeModel = require("../models/viaje.model");
const costoModel = require("../models/costo_viaje.model");
const { createHttpError } = require("../utils/errors/http.error");

// El llamador mantiene la transacción y el bloqueo compartido con remuneraciones.
const recalcular = async (client, idChofer, fecha) => {
    let diario = await viaticoModel.findByChoferFecha(client, idChofer, fecha, true);
    const cantidadViajes = await viajeModel.countRegistradosByChoferFecha(client, idChofer, fecha);
    if (!diario && !cantidadViajes) {
        return;
    }
    if (!diario || diario.id_configuracion_viatico === null) {
        const asignaciones = cantidadViajes
            ? viaticoModel.asignacionesPorRuta(await viaticoModel.viajesParaViatico(client, idChofer, fecha), Boolean(diario))
            : [];
        if (asignaciones !== null || diario) {
            await viaticoModel.aplicarPorRuta(client, idChofer, fecha, diario, asignaciones ?? []);
            return;
        }
    }
    if (!diario) {
        const { rows } = await client.query("SELECT instante_costo_diario($1, $2::date)::text AS instante", [idChofer, fecha]);
        const config = await configuracionModel.findVigenteForShare(client, rows[0].instante);
        if (!config) {
            throw createHttpError(
                "No existe configuración de viático vigente para la fecha del viaje",
                409
            );
        }
        diario = await viaticoModel.create(client, idChofer, fecha, config);
    }
    await viaticoModel.updateTotalPorViajes(client, diario.id_viatico_chofer, cantidadViajes);
    await costoModel.removeViaticosDeViajesAnulados(client, diario.id_viatico_chofer);
    if (!cantidadViajes) {
        return;
    }
    await costoModel.asignarViaticoDiario(client, idChofer, fecha, diario, cantidadViajes);

};

const estimar = async (client, idChofer, fecha, propuesta) => {
    const diario = await viaticoModel.findByChoferFecha(client, idChofer, fecha);
    const viajes = await viaticoModel.viajesParaViatico(client, idChofer, fecha, propuesta);
    if (!viajes.some(v => v.propuesto)) return null;
    if (!diario || diario.id_configuracion_viatico === null) {
        const asignaciones = viaticoModel.asignacionesPorRuta(viajes, Boolean(diario));
        if (asignaciones !== null || diario) return asignaciones?.find(v => v.propuesto)?.importe ?? '0.00';
    }
    const instante = viajes.find(v => v.instante_configuracion)?.instante_configuracion ?? propuesta.instante;
    const importe = diario?.importe_diario_aplicado ?? (await configuracionModel.findVigenteForShare(client, instante, false))?.importe_diario;
    if (importe == null) return null;
    const posicion = propuesta.idViaje == null ? viajes.length
        : 1 + viajes.filter(v => !v.propuesto && v.id_viaje < propuesta.idViaje).length;
    const centavos = Math.round(Number(importe) * 100);
    return ((Math.floor(centavos / viajes.length) + Number(posicion <= centavos % viajes.length)) / 100).toFixed(2);
};

module.exports = { recalcular, estimar };
