const { exigirPermiso, exigirJefe } = require("../middlewares/auth.middleware");
const express = require("express");
const router = express.Router();

const trayectosController = require("../controllers/trayectos.controller");
const peajes = require('../services/configuracion_peaje_trayecto.service');
const { validateId } = require('../utils/validators/common.validators');
const trayectoModel = require('../models/trayecto.model');

router.post('/:id/historico', exigirPermiso('configuraciones.crear'), exigirJefe,
    (req, res, next) => req.body?.corregir === true ? exigirPermiso('configuraciones.editar')(req, res, next) : next(), async (req, res, next) => {
    try {
        const { completar } = require('../services/historico_trayecto.service');
        res.status(201).json(await completar(req.params.id, req.body, req.auth.usuario.id_usuario));
    } catch (error) { next(error); }
});

router.get('/:id/viaticos', exigirPermiso('catalogos.consultar'), async (req, res, next) => {
    try {
        res.json(await trayectoModel.findHistorialViaticos(validateId(req.params.id)));
    } catch (error) { next(error); }
});

// Alta inmediata desde el recorrido de Viajes; reutiliza el servicio transaccional.
router.post('/:id/peaje', exigirPermiso('configuraciones.crear'), async (req, res, next) => {
    try {
        res.status(201).json(await peajes.create({ ...req.body, id_trayecto: validateId(req.params.id) }));
    } catch (error) { next(error); }
});

const combinados = require('../services/trayectos_combinados.service');
const combinado = (eliminar = false) => async (req, res, next) => {
    try { res.json(await combinados.guardar(req.params.id, req.body, eliminar, req.auth.permisos)); }
    catch (error) { next(error); }
};
router.post('/combinados', exigirPermiso('catalogos.crear'), combinado());
router.put('/combinados/:id', exigirPermiso('catalogos.editar'), (req, res, next) => req.body?.vuelta && !req.body?.id_vuelta ? exigirPermiso('catalogos.crear')(req, res, next) : next(), combinado());
router.delete('/combinados/:id', exigirPermiso('catalogos.eliminar'), combinado(true));

router.get("/", exigirPermiso("catalogos.consultar"), trayectosController.getTrayectos);
router.get("/:id", exigirPermiso("catalogos.consultar"), trayectosController.getTrayectoById);
router.post("/", exigirPermiso("catalogos.crear"), trayectosController.createTrayecto);
router.put("/:id", exigirPermiso("catalogos.editar"), trayectosController.updateTrayecto);
router.delete("/:id", exigirPermiso("catalogos.eliminar"), trayectosController.deleteTrayecto);

module.exports = router;
