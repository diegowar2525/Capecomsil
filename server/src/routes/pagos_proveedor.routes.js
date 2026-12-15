const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const { getPagos, getPagoById, createPago, anularPago } = require("../controllers/pagos_proveedor.controller");
const registroCheques = require("../models/registro_cheques.model");
const { validateMes, validateCuentas } = require("../utils/validators/resumen.validators");

const router = express.Router();
router.get("/", exigirPermiso("pagos_proveedor.consultar"), getPagos);
router.get("/registro-cheques/meses", exigirPermiso("pagos_proveedor.consultar"), async (_req, res, next) => {
    try {
        res.json(await registroCheques.listarMeses());
    } catch (error) {
        next(error);
    }
});
router.get("/registro-cheques", exigirPermiso("pagos_proveedor.consultar"), async (req, res, next) => {
    try {
        const rango = 'desde' in req.query || 'hasta' in req.query
            ? validateCuentas(req.query) : validateMes(req.query);
        res.json(await registroCheques.listar(rango));
    } catch (error) {
        next(error);
    }
});
router.get("/:id", exigirPermiso("pagos_proveedor.consultar"), getPagoById);
router.post("/", exigirPermiso("pagos_proveedor.crear"), createPago);
router.post("/:id/anular", exigirPermiso("pagos_proveedor.anular"), anularPago);

module.exports = router;
