const router = require('express').Router();
const { exigirPermiso } = require('../middlewares/auth.middleware');
const tipos = require('../models/categoria_compra.model');

const responder = (status, operacion) => async (req, res, next) => {
    try { res.status(status).json(await operacion(req)); }
    catch (error) { next(error); }
};

router.get('/categorias/', exigirPermiso('compras.consultar'), responder(200, () => tipos.listar()));
router.post('/categorias/', exigirPermiso('catalogos.crear'), responder(201, req => tipos.guardar(null, req.body)));
router.put('/categorias/:id', exigirPermiso('catalogos.editar'), responder(200, req => tipos.guardar(req.params.id, req.body)));
router.delete('/categorias/:id', exigirPermiso('catalogos.eliminar'), responder(200, req => tipos.eliminar(req.params.id)));
const { consumoMensual } = require('../models/resumen.model');
const { validateMes } = require('../utils/validators/resumen.validators');
router.get('/consumo-mechita', exigirPermiso('compras.crear'), responder(200, req => consumoMensual(validateMes(req.query))));
const prestamos = require('../services/prestamos.service');
router.get('/prestamos', exigirPermiso('compras.consultar'), responder(200, req => prestamos.consultar(undefined, undefined, req.query)));
router.get('/prestamos/:id', exigirPermiso('compras.consultar'), responder(200, req => prestamos.consultar(req.params.id)));
router.post('/prestamos', exigirPermiso('compras.crear'), responder(201, req => prestamos.guardar(req.body,undefined,undefined,req.auth.usuario.id_usuario)));
router.post('/prestamos/:id/devoluciones', exigirPermiso('compras.crear'), responder(201, req => prestamos.guardar(req.body,req.params.id)));
router.post('/prestamos/:id/anular', exigirPermiso('compras.anular'),
    responder(200, req => prestamos.anular(req.params.id, req.body, req.auth.usuario.id_usuario)));
module.exports = router;
