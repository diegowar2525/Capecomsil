const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const { porTerminal } = require('../services/vigencias_operativas.service');
const { registrarVigenciasHistoricas } = require('./vigencias_historicas.helper');

const {
    getTarifas,
    getTarifaById,
    createTarifa,
    updateTarifa,
    deleteTarifa
} = require("../controllers/tarifas.controller");

const router = express.Router();
registrarVigenciasHistoricas(router, '/:id/vigencias', 'tarifas', porTerminal);

router.get("/", exigirPermiso("tarifas.consultar"), getTarifas);
router.get("/:id", exigirPermiso("tarifas.consultar"), getTarifaById);
router.post("/", exigirPermiso("tarifas.crear"), createTarifa);
router.put("/:id", exigirPermiso("tarifas.editar"), updateTarifa);
router.delete("/:id", exigirPermiso("tarifas.eliminar"), deleteTarifa);

module.exports = router;

