const router = require("express").Router();
const controller = require("../controllers/invitaciones.controller");
const { exigirJefe, exigirPermiso } = require("../middlewares/auth.middleware");

router.use(exigirJefe);
router.get("/", exigirPermiso("usuarios.consultar"), controller.listar);
router.get("/:id", exigirPermiso("usuarios.consultar"), controller.consultar);
router.post("/", exigirPermiso("usuarios.crear"), controller.invitar);
router.post("/:id/reenviar", exigirPermiso("usuarios.crear"), controller.reenviar);
router.patch("/:id/revocar", exigirPermiso("usuarios.crear"), controller.revocar);
module.exports = router;
