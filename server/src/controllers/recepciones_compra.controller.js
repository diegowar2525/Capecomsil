const recepcionesCompraService = require("../services/recepciones_compra.service");

const createRecepcionCompra = async (req, res, next) => {
    try {
        const resultado = await recepcionesCompraService.createRecepcionCompra(req.body);
        return res.status(201).json(resultado);
    } catch (error) {
        next(error);
    }
};

const model = require('../models/recepcion_compra.model');
const detalles = require('../models/detalle_factura_proveedor.model');
const { validateId } = require('../utils/validators/common.validators');
const listar = async (_req, res, next) => {
    try { res.json(await model.findByFactura()); } catch (e) { next(e); }
};
const consultar = async (req, res, next) => {
    try {
        const rows = await model.findByFactura(null, undefined, validateId(req.params.id));
        if (!rows.length) return res.status(404).json({ message: 'Recepción no encontrada' });
        res.json(rows[0]);
    } catch (e) { next(e); }
};
const pendientes = async (_req, res, next) => {
    try { res.json(await detalles.findPendientesByFactura(null)); } catch (e) { next(e); }
};
module.exports = {
    listar, consultar, pendientes,
    createRecepcionCompra
};
