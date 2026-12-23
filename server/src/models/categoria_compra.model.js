const pool = require('../config/database');
const { validateId, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

const listar = async () => (await pool.query(`
    SELECT * FROM categoria_compra ORDER BY nombre, id_categoria_compra
`)).rows;

const guardar = async (id, data) => {
    const nombre = validateOptionalText(data?.nombre, 'nombre', 100)?.replace(/\s+/g, ' ');
    if (!nombre) throw createHttpError('Indica el nombre de la categoría.', 400);
    if (data.estado !== undefined && typeof data.estado !== 'boolean') {
        throw createHttpError('El estado debe ser verdadero o falso.', 400);
    }
    try {
        const { rows } = id == null
            ? await pool.query('INSERT INTO categoria_compra(nombre,estado) VALUES($1,$2) RETURNING *',
                [nombre,data.estado ?? true])
            : await pool.query(`UPDATE categoria_compra SET nombre=$2,estado=COALESCE($3,estado)
                WHERE id_categoria_compra=$1 AND (codigo IS DISTINCT FROM 'CONSUMO_MENSUAL' OR nombre=$2) AND (codigo IS NULL OR codigo NOT IN ('GENERAL','MANTENIMIENTO','CONSUMO_MENSUAL') OR $3 IS DISTINCT FROM false) RETURNING *`, [validateId(id),nombre,data.estado ?? null]);
        if (!rows.length) throw createHttpError('Categoría inexistente o protegida.', 404);
        return rows[0];
    } catch (error) {
        if (error.code === '23505') throw createHttpError('Ya existe una categoría con ese nombre.', 409);
        throw error;
    }
};

const eliminar = async id => {
    try {
        const { rows } = await pool.query(`DELETE FROM categoria_compra t
            WHERE t.id_categoria_compra=$1 AND t.codigo IS NULL RETURNING *`, [validateId(id)]);
        if (!rows.length) throw createHttpError('Categoría inexistente o protegida.', 404);
        return rows[0];
    } catch (error) {
        if (error.code === '23503') throw createHttpError('La categoría está en uso. Puedes desactivarla.', 409);
        throw error;
    }
};

module.exports = { listar, guardar, eliminar };
