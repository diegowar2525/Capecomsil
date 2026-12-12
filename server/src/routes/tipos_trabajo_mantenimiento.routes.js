const router = require('express').Router();
const { exigirPermiso } = require('../middlewares/auth.middleware');
const tipos = require('../models/tipo_trabajo_mantenimiento.model');

const responder = (status, operacion) => async (req, res, next) => {
    try { res.status(status).json(await operacion(req)); }
    catch (error) { next(error); }
};

router.get('/', exigirPermiso('mantenimientos.consultar'), responder(200, () => tipos.listar()));
router.post('/', exigirPermiso('catalogos.crear'), responder(201, req => tipos.guardar(null, req.body)));
router.put('/:id', exigirPermiso('catalogos.editar'), responder(200, req => tipos.guardar(req.params.id, req.body)));
router.delete('/:id', exigirPermiso('catalogos.eliminar'), responder(200, req => tipos.eliminar(req.params.id)));
module.exports = router;
