const { exigirPermiso } = require("../middlewares/auth.middleware");
const router = require("express").Router();
const controller = require("../controllers/informes.controller");
const resumen = require('../controllers/resumen.controller');

router.get('/resumen-mensual', exigirPermiso('informes.consultar'), resumen.getMensual);
router.get('/cuentas-por-cobrar', exigirPermiso('informes.consultar'), resumen.getCuentasPorCobrar);

router.get('/produccion', exigirPermiso('informes.consultar'), require('../controllers/produccion.controller').findAll);
router.get("/viajes", exigirPermiso("informes.consultar"), controller.getViajes);
router.get("/resumen-economico", exigirPermiso("informes.consultar"), controller.getResumen);
router.get("/viaticos", exigirPermiso("informes.consultar"), controller.getViaticos);
router.get("/consumo-combustible", exigirPermiso("informes.consultar"), controller.getCombustible);

router.get('/combustible-costos', exigirPermiso('informes.consultar'), async (req, res, next) => {
    try {
        const { fecha_desde, fecha_hasta, id_vehiculo } = require('../utils/validators/informe.validators').validateFiltros(req.query);
        res.json(await require('../models/costos_operativos.model').combustible({
            desde: fecha_desde, hasta: fecha_hasta, id_vehiculo
        }));
    } catch (error) {
        next(error);
    }
});

router.get('/costos-operativos', exigirPermiso('informes.consultar'), exigirPermiso('gastos.consultar'), async (req, res, next) => {
    try {
        res.json(await require('../services/costos_operativos.service').listarConsulta(req.query));
    } catch (error) {
        next(error);
    }
});

module.exports = router;
