const viajesService = require("../services/viajes.service");
const viajesEdicionService = require("../services/viajes_edicion.service");
const { consultarConfiguracion } = require("../services/viajes_preparacion.service");
const { estimar } = require("../services/costos_viaje.service");

const estimarCostos = async (req, res, next) => {
    try {
        const incluirSaldo = req.auth.permisos.includes('abastecimientos.consultar');
        return res.json(await estimar(req.body, req.params.id, incluirSaldo));
    } catch (error) {
        next(error);
    }
};

const consultarTarifas = async (req, res, next) => {
    try {
        return res.json(await consultarConfiguracion(req.body, req.params.id));
    } catch (error) {
        next(error);
    }
};

const updateViaje = async (req, res, next) => {
    try {
        const resultado = await viajesEdicionService.updateViaje(req.params.id, req.body, req.auth.usuario.id_usuario);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

const getHistorialViaje = async (req, res, next) => {
    try {
        const resultado = await viajesEdicionService.getHistorialViaje(req.params.id);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

const createViaje = async (req, res, next) => {
    try {
        const resultado = await viajesService.createViaje(req.body);
        return res.status(201).json(resultado);
    } catch (error) {
        next(error);
    }
};

const getViajes = async (req, res, next) => {
    try {
        const resultado = await viajesService.getViajes(req.query);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

const getViajeById = async (req, res, next) => {
    try {
        const resultado = await viajesService.getViajeById(req.params.id);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

const anularViaje = async (req, res, next) => {
    try {
        const resultado = await viajesService.anularViaje(req.params.id, req.body, req.auth.usuario.id_usuario);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

const actualizarCostosAnulado = async (req, res, next) => {
    try {
        const resultado = await viajesService.actualizarCostosAnulado(req.params.id, req.body, req.auth.usuario.id_usuario);
        return res.status(200).json(resultado);
    } catch (error) {
        next(error);
    }
};

module.exports = {
    ultimaUbicacion: async (req, res, next) => {
        try {
            res.set('Cache-Control', 'no-store').json({ ubicacion: await viajesService.ultimaUbicacion(req.query) });
        } catch (error) { next(error); }
    },
    consultarTarifas,
    estimarCostos,
    updateViaje,
    getHistorialViaje,
    getViajes,
    getViajeById,
    anularViaje,
    actualizarCostosAnulado,
    createViaje
};
