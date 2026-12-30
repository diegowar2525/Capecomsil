const { exigirPermiso } = require("../middlewares/auth.middleware");
const router = require("express").Router();
const controller = require("../controllers/abastecimientos_combustible.controller");

router.get("/", exigirPermiso("abastecimientos.consultar"), controller.getAbastecimientos);
router.get("/:id", exigirPermiso("abastecimientos.consultar"), controller.getAbastecimientoById);
router.post("/", exigirPermiso("abastecimientos.crear"), exigirPermiso("compras.crear"), (req,res,next) => {
    if(req.body?.pagado && !req.auth.permisos.includes("pagos_proveedor.crear")) return res.status(403).json({message:"No tiene permiso para registrar pagos"});
    next();
}, controller.createAbastecimiento);
router.put('/:id', exigirPermiso('abastecimientos.crear'), exigirPermiso('compras.crear'), controller.actualizarAbastecimiento);
router.post("/:id/anular", exigirPermiso("abastecimientos.anular"), controller.anularAbastecimiento);

module.exports = router;
