const router = require('express').Router();
const pool = require('../config/database');
const { exigirPermiso } = require('../middlewares/auth.middleware');
const { validateData } = require('../utils/validators/banco.validators');
const { validateId } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

const responder = (sql, parametros = () => [], status = 200, lista = false) => async (req, res, next) => {
    try {
        const { rows } = await pool.query(sql, parametros(req));
        if (!lista && !rows.length) throw createHttpError('Categoría de gasto no encontrada', 404);
        res.status(status).json(lista ? rows : rows[0]);
    } catch (error) {
        if (error.code === '23505') return next(createHttpError('Ya existe una categoría con ese nombre', 409));
        if (error.code === '23503') return next(createHttpError('La categoría está vinculada a gastos. Puedes desactivarla.', 409));
        next(error);
    }
};

const datos = req => {
    const { nombre, estado } = validateData(req.body);
    return [nombre, estado];
};

router.get('/', exigirPermiso('gastos.consultar'),
    responder('SELECT * FROM categoria_gasto ORDER BY nombre', undefined, 200, true));
router.post('/', exigirPermiso('catalogos.crear'),
    responder('INSERT INTO categoria_gasto(nombre,estado) VALUES($1,$2) RETURNING *', datos, 201));
router.put('/:id', exigirPermiso('catalogos.editar'),
    responder('UPDATE categoria_gasto SET nombre=$1,estado=$2 WHERE id_categoria_gasto=$3 RETURNING *',
        req => [...datos(req), validateId(req.params.id)]));
router.delete('/:id', exigirPermiso('catalogos.eliminar'),
    responder('DELETE FROM categoria_gasto WHERE id_categoria_gasto=$1 RETURNING *', req => [validateId(req.params.id)]));

module.exports = router;
