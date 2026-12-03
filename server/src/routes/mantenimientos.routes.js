const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const { anularMantenimiento } = require("../controllers/anulaciones.controller");
const {
    getMantenimientos,
    getMantenimientoById,
    createMantenimiento
} = require("../controllers/mantenimientos.controller");

const router = express.Router();
router.post('/:id/pagos/:idPago/anular', exigirPermiso('gastos.anular'), async(req,res,next)=>{
    try { res.json(await require('../services/pagos_mantenimiento.service').anularPago(req.params.id,req.params.idPago,req.body)); }
    catch(e){next(e);}
});
router.put('/:id', exigirPermiso('mantenimientos.editar'), require('../controllers/mantenimientos_edicion.controller').updateMantenimiento);
router.get('/:id/historial', exigirPermiso('mantenimientos.historial'), require('../controllers/mantenimientos_edicion.controller').getHistorial);
router.post("/:id/pagos", exigirPermiso("mantenimientos.pagar"), require("../controllers/pagos_mantenimiento.controller").createPago);
router.post("/:id/cumplimientos", exigirPermiso("mantenimientos.registrar_cumplimientos"), require("../controllers/mantenimientos.controller").registrarCumplimientos);
router.post("/:id/anular", exigirPermiso("mantenimientos.anular"), anularMantenimiento);

router.get("/", exigirPermiso("mantenimientos.consultar"), getMantenimientos);
router.get("/:id", exigirPermiso("mantenimientos.consultar"), getMantenimientoById);
router.post("/", exigirPermiso("mantenimientos.crear"), createMantenimiento);

module.exports = router;
