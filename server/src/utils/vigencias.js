const { createHttpError } = require("./errors/http.error");

// Los identificadores provienen exclusivamente de constantes internas de los modelos.
const obtenerVigenciaEditable = async (client, tabla, pk, id) => {
    const { rows } = await client.query(`
        SELECT *, tsrange(vigente_desde, vigente_hasta, '[)')
            @> timezone('America/Guayaquil', clock_timestamp()) AS vigente
        FROM ${tabla} WHERE ${pk} = $1 FOR UPDATE
    `, [id]);
    const actual = rows[0];
    if (actual && (!actual.vigente || actual.estado === false || actual.reemplazada_en != null)) {
        throw createHttpError("Solo se puede reemplazar una configuración vigente y activa", 409);
    }
    return actual ?? null;
};

const instanteParaFecha = async (client, fecha) => {
    const { rows } = await client.query("SELECT instante_para_fecha($1::date)::text AS instante", [fecha]);
    return rows[0].instante;
};

module.exports = { obtenerVigenciaEditable, instanteParaFecha };
