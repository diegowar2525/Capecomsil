const express = require("express");
const { exigirPermiso } = require("../middlewares/auth.middleware");
const controller = require("../controllers/facturas_cliente.controller");
const { cerrarPorAjuste } = require("../services/ajuste_factura.service");
const router = express.Router();
router.get("/", exigirPermiso("facturas_cliente.consultar"), controller.getAll);
router.get("/:id", exigirPermiso("facturas_cliente.consultar"), controller.getById);
router.post("/", exigirPermiso("facturas_cliente.crear"), controller.create);
router.post("/:id/anular", exigirPermiso("facturas_cliente.anular"), controller.anular);
router.post("/:id/ajuste-cierre", exigirPermiso("cobros_cliente.crear"), async (req, res, next) => {
    try {
        res.json(await cerrarPorAjuste('cliente', req.params.id, req.body, req.auth.usuario.id_usuario));
    } catch (error) {
        next(error);
    }
});
module.exports = router;
