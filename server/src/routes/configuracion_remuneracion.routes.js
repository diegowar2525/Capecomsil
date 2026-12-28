const { exigirPermiso } = require("../middlewares/auth.middleware");
const router = require("express").Router();
const controller = require("../controllers/configuracion_remuneracion.controller");
const vigencias = require('../services/vigencias_remuneracion.service');
const { registrarVigenciasHistoricas } = require('./vigencias_historicas.helper');

registrarVigenciasHistoricas(router, '/vigencias', 'configuraciones', {
    listar: () => vigencias.listar(),
    revisar: (_id, datos, usuario) => vigencias.revisar(datos, usuario)
});
router.get("/", exigirPermiso("configuraciones.consultar"), controller.findAll);
router.post("/", exigirPermiso("configuraciones.crear"), controller.create);
router.put("/:id", exigirPermiso("configuraciones.editar"), controller.update);
router.delete("/:id", exigirPermiso("configuraciones.eliminar"), controller.remove);
router.get("/:id", exigirPermiso("configuraciones.consultar"), controller.findById);
module.exports = router;

