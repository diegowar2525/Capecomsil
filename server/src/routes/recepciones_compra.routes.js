const { exigirPermiso } = require("../middlewares/auth.middleware");
const express = require("express");
const { anularRecepcion } = require("../controllers/anulaciones.controller");
const { createRecepcionCompra, listar, consultar, pendientes } = require("../controllers/recepciones_compra.controller");

const router = express.Router();
router.get('/', exigirPermiso('recepciones.consultar'), listar);
router.get('/pendientes', exigirPermiso('recepciones.consultar'), pendientes);
router.get('/:id', exigirPermiso('recepciones.consultar'), consultar);
router.post("/:id/anular", exigirPermiso("recepciones.anular"), anularRecepcion);
router.post("/", exigirPermiso("recepciones.crear"), createRecepcionCompra);

module.exports = router;
