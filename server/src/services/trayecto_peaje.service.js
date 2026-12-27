const { validateDecimal } = require('../utils/validators/common.validators');
const { createHttpError } = require('../utils/errors/http.error');

function validarPeaje(value) {
    return value === null || value === '' ? null : validateDecimal(value, 'peaje', 10, 2);
}

async function guardarImporte(client, id, importe, permisos, tipo) {
    const tabla = tipo === 'peaje' ? 'configuracion_peaje_trayecto' : 'configuracion_viatico_trayecto';
    const clave = `id_${tabla}`;
    const { rows } = await client.query(`SELECT * FROM ${tabla}
        WHERE id_trayecto=$1 AND reemplazada_en IS NULL AND vigente_desde <= timezone('America/Guayaquil', clock_timestamp())
        AND (vigente_hasta IS NULL OR vigente_hasta > timezone('America/Guayaquil', clock_timestamp())) FOR UPDATE`, [id]);
    const actual = rows[0];
    if ((!actual && importe === null) || (actual && importe !== null && Number(actual.importe) === Number(importe))) return;
    const permiso = importe === null ? 'configuraciones.eliminar' : actual ? 'configuraciones.editar' : 'configuraciones.crear';
    if (!permisos?.includes(permiso)) throw createHttpError(`No tienes permiso para modificar el ${tipo}`, 403);
    if (importe === null && actual) {
        await client.query(`UPDATE ${tabla}
            SET vigente_hasta=timezone('America/Guayaquil', clock_timestamp())
            WHERE ${clave}=$1`, [actual[clave]]);
    } else if (importe !== null) {
        await client.query(`INSERT INTO ${tabla} (id_trayecto, importe)
            VALUES ($1, $2)`, [id, importe]);
    }
}
const guardarPeaje = (client, id, importe, permisos) => guardarImporte(client, id, importe, permisos, 'peaje');
const guardarViatico = (client, id, importe, permisos) => guardarImporte(client, id, importe, permisos, 'viático');
module.exports = { validarPeaje, guardarPeaje, guardarViatico };
