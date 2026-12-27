const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const periodos = require("../services/periodos_trabajo_chofer.service");

const {
    getChoferes,
    getChoferById,
    createChofer,
    updateChofer,
    deleteChofer
} = require("../controllers/choferes.controller");

const router = express.Router();

router.get("/", exigirPermiso("catalogos.consultar"), getChoferes);
router.get("/:id/periodos-trabajo", exigirPermiso("catalogos.consultar"), async (req, res, next) => {
    try {
        res.json(await periodos.listar(req.params.id));
    } catch (error) {
        next(error);
    }
});
const revisarPeriodos = confirmar => async (req, res, next) => {
    try {
        res.json(await periodos.revisar(req.params.id, req.body, confirmar ? req.auth.usuario.id_usuario : null));
    } catch (error) {
        next(error);
    }
};
router.post("/:id/periodos-trabajo/vista-previa", exigirPermiso("catalogos.editar"), revisarPeriodos(false));
router.post("/:id/periodos-trabajo", exigirPermiso("catalogos.editar"), revisarPeriodos(true));
router.get("/:id", exigirPermiso("catalogos.consultar"), getChoferById);
router.post("/", exigirPermiso("catalogos.crear"), createChofer);
router.put("/:id", exigirPermiso("catalogos.editar"), updateChofer);
router.delete("/:id", exigirPermiso("catalogos.eliminar"), deleteChofer);

module.exports = router;
