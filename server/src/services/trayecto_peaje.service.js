const { validateDecimal } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

function validarPeaje(value) {
    return value === null || value === '' ? null : validateDecimal(value, 'peaje', 10, 2);
}

async function guardarPeaje(client, id, importe, permisos) {
    const { rows } = await client.query(`SELECT * FROM configuracion_peaje_trayecto
        WHERE id_trayecto=$1 AND vigente_desde <= timezone('America/Guayaquil', clock_timestamp())
        AND (vigente_hasta IS NULL OR vigente_hasta > timezone('America/Guayaquil', clock_timestamp())) FOR UPDATE`, [id]);
    const actual = rows[0];
    if ((!actual && importe === null) || (actual && importe !== null && Number(actual.importe) === Number(importe))) return;
    const permiso = importe === null ? 'configuraciones.eliminar' : actual ? 'configuraciones.editar' : 'configuraciones.crear';
    if (!permisos?.includes(permiso)) throw createHttpError('No tienes permiso para modificar el peaje', 403);
    if (importe === null && actual) {
        await client.query(`UPDATE configuracion_peaje_trayecto
            SET vigente_hasta=timezone('America/Guayaquil', clock_timestamp())
            WHERE id_configuracion_peaje_trayecto=$1`, [actual.id_configuracion_peaje_trayecto]);
    } else if (importe !== null) {
        await client.query(`INSERT INTO configuracion_peaje_trayecto (id_trayecto, importe)
            VALUES ($1, $2)`, [id, importe]);
    }
}
module.exports = { validarPeaje, guardarPeaje };
