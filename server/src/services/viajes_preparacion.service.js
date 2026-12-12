const modalidadTarifaModel = require("../models/modalidad_tarifa.model");
const tarifaCapacidadModel = require("../models/tarifa_capacidad.model");
const peajeModel = require("../models/configuracion_peaje_trayecto.model");
const trayectoModel = require("../models/trayecto.model");
const vehiculoModel = require("../models/vehiculo.model");
const choferModel = require("../models/chofer.model");
const productoModel = require("../models/producto_transportado.model");
const tarifaModel = require("../models/tarifa.model");
const { validateRecorrido } = require("../utils/validators/tramo_viaje.validators");
const { createHttpError } = require("../utils/errors/http.error");
const { validateId, validateDate } = require("../utils/validators/common.validators");
const { instanteParaFecha } = require("../utils/vigencias");
const pool = require("../config/database");
const viajeModel = require("../models/viaje.model");
const detalleModel = require("../models/detalle_viaje.model");

const errorConfiguracion = async (client, detalle, tipo, capacidad, instante, instanteFijo) => {
    const { rows: [contexto] } = await client.query(`
        SELECT g.nombre AS gasolinera, t.nombre AS terminal,
            $3::timestamp::date >= timezone('America/Guayaquil', clock_timestamp())::date AS admite_vigencia_nueva
        FROM gasolinera g CROSS JOIN terminal t
        WHERE g.id_gasolinera = $1 AND t.id_terminal = $2
    `, [detalle.id_gasolinera, detalle.id_terminal, instante]);
    if (!contexto) throw createHttpError('La gasolinera o el terminal indicado no existe.', 400);
    const ambito = tipo === 'TARIFA_CAPACIDAD' ? ` con un vehículo de ${Number(capacidad).toLocaleString('es-EC')} galones`
        : tipo === 'TARIFA_TERMINAL' ? ` desde ${contexto.terminal}` : '';
    const concepto = tipo === 'MODALIDAD' ? 'modalidad de tarifa' : 'tarifa';
    const error = createHttpError(`Falta configurar una ${concepto} vigente para ${contexto.gasolinera}${ambito}.`, 409);
    error.publicCode = 'VIAJE_CONFIGURACION_TARIFA_FALTANTE';
    error.configuracionTarifa = {
        tipo, gasolinera: contexto.gasolinera, id_gasolinera: detalle.id_gasolinera,
        ...(tipo === 'TARIFA_TERMINAL' ? { terminal: contexto.terminal, id_terminal: detalle.id_terminal } : {}),
        ...(tipo === 'TARIFA_CAPACIDAD' ? { capacidad_galones: Number(capacidad) } : {}),
        admite_vigencia_nueva: contexto.admite_vigencia_nueva && !instanteFijo
    };
    return error;
};

const resolverTarifa = async (client, detalle, capacidad, instante, instanteFijo, bloquear) => {
    const modalidad = await modalidadTarifaModel.findVigente(client, detalle.id_gasolinera, instante, bloquear);
    if (!modalidad) throw await errorConfiguracion(client, detalle, 'MODALIDAD', null, instante, instanteFijo);
    const porCapacidad = modalidad.modalidad === 'POR_CAPACIDAD';
    const tarifa = porCapacidad
        ? await tarifaCapacidadModel.findVigente(client, detalle.id_gasolinera, capacidad, instante, bloquear)
        : await tarifaModel.findVigenteForUpdate(client, detalle.id_gasolinera, detalle.id_terminal, instante, bloquear);
    if (!tarifa) {
        throw await errorConfiguracion(client, detalle, porCapacidad ? 'TARIFA_CAPACIDAD' : 'TARIFA_TERMINAL', capacidad, instante, instanteFijo);
    }
    return tarifa;
};

const coincidenReferencias = (a, b) => a.id_detalle_viaje === b.id_detalle_viaje
    && a.id_gasolinera === b.id_gasolinera && a.id_terminal === b.id_terminal;

const consultarConfiguracion = async (data, idViaje) => {
    const fecha = validateDate(data?.fecha_inicio);
    const idVehiculo = validateId(data.id_vehiculo);
    const terminal = validateId(data.id_terminal);
    if (!Array.isArray(data.detalles)) {
        throw createHttpError('Indique las entregas para consultar sus tarifas.', 400);
    }
    const detalles = data.detalles.map(d => ({
        id_terminal: terminal, id_gasolinera: validateId(d?.id_gasolinera),
        id_detalle_viaje: d.id_detalle_viaje == null ? null : validateId(d.id_detalle_viaje)
    }));
    const vehiculo = await vehiculoModel.findById(idVehiculo);
    if (!vehiculo) throw createHttpError('El vehículo no existe.', 400);
    const viaje = idViaje == null ? null : await viajeModel.findById(validateId(idViaje));
    if (idViaje != null && !viaje) throw createHttpError('Viaje no encontrado.', 404);
    const mismaFecha = viaje?.fecha_inicio === fecha;
    const instanteFijo = mismaFecha ? viaje.instante_configuracion : null;
    const instante = instanteFijo ?? await instanteParaFecha(pool, fecha);
    const anteriores = mismaFecha && viaje.id_vehiculo === idVehiculo
        ? await detalleModel.findByViaje(viaje.id_viaje, pool) : [];
    const consultadas = new Set();
    const faltantes = [];
    for (const detalle of detalles) {
        if (anteriores.some(a => coincidenReferencias(a, detalle)) || consultadas.has(detalle.id_gasolinera)) continue;
        consultadas.add(detalle.id_gasolinera);
        try {
            await resolverTarifa(pool, detalle, vehiculo.capacidad_transporte, instante, Boolean(instanteFijo), false);
        } catch (error) {
            if (!error.configuracionTarifa) throw error;
            faltantes.push({ message: error.message, configuracionTarifa: error.configuracionTarifa });
        }
    }
    return faltantes;
};

const preparar = async (client, datosValidados, anteriores = [], conservarPeajes = false, detallesAnteriores = [], conservarTarifas = false, instanteFijo = false) => {
    const trayectos = new Map();
    for (const id of [
        ...new Set(
            datosValidados.tramos.map((t) => {
                return t.id_trayecto;
            })
        )
    ].sort((a, b) => {
        return a - b;
    })) {
        const trayecto = await trayectoModel.findByIdForShare(client, id);
        if (!trayecto) {
            throw createHttpError("El trayecto indicado no existe", 400);
        }
        if (!trayecto.estado && !datosValidados.tramos.filter(t => t.id_trayecto === id).every(t =>
            anteriores.some(a => a.id_tramo_viaje === t.id_tramo_viaje && a.id_trayecto === id))) {
            throw createHttpError("El trayecto indicado está inactivo", 409);
        }
        const peaje = await peajeModel.findVigenteForShare(
            client,
            id,
            datosValidados.instante_configuracion ?? datosValidados.instante_consulta
        );
        const conservaTodos = conservarPeajes && datosValidados.tramos.filter(t => t.id_trayecto === id).every(t =>
            anteriores.some(a => a.id_tramo_viaje === t.id_tramo_viaje && a.id_trayecto === id));
        if (!peaje && !conservaTodos) {
            throw createHttpError(
                `Falta configurar el peaje vigente del trayecto ${id}; indique cero si no tiene peaje`,
                409
            );
        }
        trayecto.id_configuracion_peaje_trayecto = peaje?.id_configuracion_peaje_trayecto;
        trayecto.peaje_aplicado = peaje?.importe;
        trayectos.set(id, trayecto);
    }
    const recorrido = datosValidados.tramos.map((t) => {
        const previo = conservarPeajes && anteriores.find(a => a.id_tramo_viaje === t.id_tramo_viaje && a.id_trayecto === t.id_trayecto);
        return {
            ...trayectos.get(t.id_trayecto),
            ...t,
            ...(previo ? { id_configuracion_peaje_trayecto: previo.id_configuracion_peaje_trayecto, peaje_aplicado: previo.peaje_aplicado } : {}),
            kilometros: anteriores.find(a => a.id_tramo_viaje === t.id_tramo_viaje && a.id_trayecto === t.id_trayecto)?.kilometros ?? trayectos.get(t.id_trayecto).kilometros
        };
    });
    validateRecorrido(recorrido, datosValidados.detalles);
    const vehiculo = await vehiculoModel.findByIdForShare(client, datosValidados.id_vehiculo);
    if (!vehiculo) {
        throw createHttpError("El vehículo no existe", 400);
    }
    if (!(await choferModel.findByIdForShare(client, datosValidados.id_chofer))) {
        throw createHttpError("El chofer no existe", 400);
    }
    const capacidad = await vehiculoModel.getCapacidadViaje(
        client,
        datosValidados.id_vehiculo,
        datosValidados.detalles.map((d) => {
            return d.galones;
        })
    );
    if (!capacidad.suficiente) {
        throw createHttpError(
            "Los galones del viaje exceden la capacidad máxima del vehículo",
            400
        );
    }
    const productos = [
        ...new Set(
            datosValidados.detalles.map((d) => {
                return d.id_producto_transportado;
            })
        )
    ].sort((a, b) => {
        return a - b;
    });
    for (const id of productos) {
        if (!(await productoModel.findByIdForShare(client, id))) {
            throw createHttpError("El producto transportado no existe", 400);
        }
    }
    const tarifas = new Map();
    const porReferencia = new Map();
    const instante = datosValidados.instante_configuracion ?? datosValidados.instante_consulta;
    const ordenados = [...datosValidados.detalles].sort((a, b) => a.id_gasolinera - b.id_gasolinera || a.id_terminal - b.id_terminal);
    for (const detalle of ordenados) {
        const previo = conservarTarifas && detallesAnteriores.find(d => coincidenReferencias(d, detalle));
        if (previo) {
            tarifas.set(detalle, { id_tarifa: previo.id_tarifa, id_tarifa_capacidad: previo.id_tarifa_capacidad,
                valor_por_galon: previo.tarifa_aplicada });
            continue;
        }
        const clave = `${detalle.id_gasolinera}:${detalle.id_terminal}`;
        if (!porReferencia.has(clave)) {
            const tarifa = await resolverTarifa(client, detalle, capacidad.capacidad_transporte, instante, instanteFijo, true);
            porReferencia.set(clave, tarifa);
        }
        tarifas.set(detalle, porReferencia.get(clave));
    }
    return { recorrido, tarifas };
};

module.exports = { preparar, consultarConfiguracion };
