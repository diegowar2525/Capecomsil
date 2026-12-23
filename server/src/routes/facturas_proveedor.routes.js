const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const { getPagosByFactura } = require("../controllers/pagos_proveedor.controller");
const { cerrarPorAjuste } = require("../services/ajuste_factura.service");
const {
    getFacturasProveedor,
    anularFacturaProveedor,
    getRecepciones,
    getPendientesRecepcion,
    getFacturaProveedorById,
    createFacturaProveedor,
    createPrestamoMechita
} = require("../controllers/facturas_proveedor.controller");

const router = express.Router();
router.use(require('./finanzas_proveedor.routes'));
router.get("/:id/pagos", exigirPermiso("pagos_proveedor.consultar"), getPagosByFactura);
router.get("/", exigirPermiso("compras.consultar"), getFacturasProveedor);
router.get("/:id", exigirPermiso("compras.consultar"), getFacturaProveedorById);
router.get("/:id/recepciones", exigirPermiso("recepciones.consultar"), getRecepciones);
router.get("/:id/pendientes-recepcion", exigirPermiso("recepciones.consultar"), getPendientesRecepcion);
router.post("/", exigirPermiso("compras.crear"), createFacturaProveedor);
router.post("/prestamos-mechita", exigirPermiso("compras.crear"), createPrestamoMechita);
router.post("/:id/anular", exigirPermiso("compras.anular"), anularFacturaProveedor);
router.post("/:id/ajuste-cierre", exigirPermiso("pagos_proveedor.crear"), async (req, res, next) => {
    try {
        res.json(await cerrarPorAjuste('proveedor', req.params.id, req.body, req.auth.usuario.id_usuario));
    } catch (error) {
        next(error);
    }
});

module.exports = router;
