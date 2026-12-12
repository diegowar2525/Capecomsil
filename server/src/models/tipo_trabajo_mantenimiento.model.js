const pool = require('../config/database');
const { validateId, validateOptionalText } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

const listar = async () => (await pool.query(`
    SELECT * FROM tipo_trabajo_mantenimiento ORDER BY nombre, id_tipo_trabajo_mantenimiento
`)).rows;

const guardar = async (id, data) => {
    const nombre = validateOptionalText(data?.nombre, 'nombre', 100)?.replace(/\s+/g, ' ');
    if (!nombre) throw createHttpError('Indica el nombre del trabajo.', 400);
    if (data.estado !== undefined && typeof data.estado !== 'boolean') {
        throw createHttpError('El estado debe ser verdadero o falso.', 400);
    }
    try {
        const { rows } = id == null
            ? await pool.query('INSERT INTO tipo_trabajo_mantenimiento(nombre,estado) VALUES($1,$2) RETURNING *',
                [nombre,data.estado ?? true])
            : await pool.query(`UPDATE tipo_trabajo_mantenimiento SET nombre=$2,estado=COALESCE($3,estado)
                WHERE id_tipo_trabajo_mantenimiento=$1 RETURNING *`, [validateId(id),nombre,data.estado ?? null]);
        if (!rows.length) throw createHttpError('Tipo de trabajo no encontrado.', 404);
        return rows[0];
    } catch (error) {
        if (error.code === '23505') throw createHttpError('Ya existe un tipo de trabajo con ese nombre.', 409);
        throw error;
    }
};

const eliminar = async id => {
    try {
        const { rows } = await pool.query(`DELETE FROM tipo_trabajo_mantenimiento t
            WHERE t.id_tipo_trabajo_mantenimiento=$1 RETURNING *`, [validateId(id)]);
        if (!rows.length) throw createHttpError('Tipo de trabajo no encontrado.', 404);
        return rows[0];
    } catch (error) {
        if (error.code === '23503') throw createHttpError('El tipo de trabajo está en uso. Puedes desactivarlo.', 409);
        throw error;
    }
};

// El nombre queda guardado como se aplicó en el mantenimiento.
const prepararTrabajo = async (client, data, anterior = null) => {
    if (data?.id_tipo_trabajo_mantenimiento == null) {
        return anterior?.id_tipo_trabajo_mantenimiento && data?.tipo === anterior.tipo
            ? { ...data, id_tipo_trabajo_mantenimiento: anterior.id_tipo_trabajo_mantenimiento }
            : data;
    }
    const id = validateId(data.id_tipo_trabajo_mantenimiento);
    if (id === anterior?.id_tipo_trabajo_mantenimiento) return { ...data, tipo: anterior.tipo };
    const { rows: [tipo] } = await client.query(`SELECT nombre,estado FROM tipo_trabajo_mantenimiento
        WHERE id_tipo_trabajo_mantenimiento=$1 FOR SHARE`, [id]);
    if (!tipo?.estado) throw createHttpError('Selecciona un tipo de trabajo activo.', 400);
    return { ...data, tipo: tipo.nombre };
};

module.exports = { listar, guardar, eliminar, prepararTrabajo };
