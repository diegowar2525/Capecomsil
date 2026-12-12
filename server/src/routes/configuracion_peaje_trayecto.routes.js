const { exigirPermiso } = require("../middlewares/auth.middleware");
const router = require("express").Router();
const controller = require("../controllers/configuracion_peaje_trayecto.controller");
const { findHistorialCostosRuta } = require("../models/configuracion_peaje_trayecto.model");
const soloConsulta = (req, res) => res.status(409).json({ message: 'Configura el peaje desde Trayectos para conservar su historial.' });
router.get("/", exigirPermiso("configuraciones.consultar"), controller.findAll);
router.get("/historial", exigirPermiso("configuraciones.consultar"), async (_req, res, next) => {
    try {
        res.json(await findHistorialCostosRuta());
    } catch (error) { next(error); }
});
router.post("/", exigirPermiso("configuraciones.crear"), soloConsulta);
router.put("/:id", exigirPermiso("configuraciones.editar"), soloConsulta);
router.delete("/:id", exigirPermiso("configuraciones.eliminar"), soloConsulta);
router.get("/:id", exigirPermiso("configuraciones.consultar"), controller.findById);
module.exports = router;
