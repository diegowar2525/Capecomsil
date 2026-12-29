const { createHash } = require('node:crypto');
const pool = require('../config/database');
const { lock } = require('../utils/transaction.lock');
const { createHttpError } = require('../utils/errors/http.error');
const { validateDecimal, validateId, validateOptionalText } = require('../utils/validators/common.validators');
const { validateConfiguracion } = require('../utils/validators/configuracion_combustible.validators');
const { formatoInstante, planificarVigencia, rangoAfectado } = require('../utils/vigencias_historicas');

const combustible = {
    tabla: 'configuracion_combustible',
    clave: 'id_configuracion_combustible',
    alcance: [],
    importes: ['precio_por_galon', 'consumo_galones_km'],
    principal: 'precio_por_galon',
    observacion: true,
    valores(datos) {
        const { precio_por_galon, consumo_galones_km } = validateConfiguracion({
            precio_por_galon: datos.precio_por_galon, consumo_galones_km: datos.consumo_galones_km
        });
        return { importe: precio_por_galon, precio_por_galon, consumo_galones_km };
    }
};

function catalogoTarifa(tabla, alcance) {
    return {
        tabla,
        clave: 'id_' + tabla,
        alcance,
        importes: ['valor_por_galon'],
        principal: 'valor_por_galon',
        conEstado: true,
        valores(datos) {
            const valor_por_galon = validateDecimal(datos.valor_por_galon, 'Valor por galón', 8, 4);
            return { importe: valor_por_galon, valor_por_galon };
        }
    };
}

const porTerminal = catalogoTarifa('tarifa', ['id_gasolinera', 'id_terminal']);
const porCapacidad = catalogoTarifa('tarifa_capacidad', ['id_gasolinera', 'capacidad_galones']);
const modalidad = {
    tabla: 'modalidad_tarifa_gasolinera',
    clave: 'id_modalidad_tarifa',
    alcance: ['id_gasolinera'],
    alcanceDirecto: true,
    importes: ['modalidad'],
    principal: 'modalidad',
    esModalidad: true,
    valores(datos) {
        if (!['POR_TERMINAL', 'POR_CAPACIDAD'].includes(datos.modalidad)) {
            throw createHttpError('Selecciona una modalidad de tarifa válida.', 400);
        }
        return { importe: datos.modalidad, modalidad: datos.modalidad };
    }
};

async function obtenerAlcance(client, catalogo, id) {
    if (!catalogo.alcance.length) return [];
    if (catalogo.alcanceDirecto) return [validateId(id)];
    const { rows: [fila] } = await client.query(
        `SELECT ${catalogo.alcance.join(', ')} FROM ${catalogo.tabla} WHERE ${catalogo.clave} = $1`,
        [validateId(id)]
    );
    if (!fila) throw createHttpError('La tarifa seleccionada no existe.', 404);
    return catalogo.alcance.map(campo => fila[campo]);
}

async function historial(client, catalogo, alcance) {
    const condiciones = catalogo.alcance.map((campo, i) => `AND ${campo} = $${i + 1}`);
    const { rows: [fila] } = await client.query(`SELECT
        to_char(timezone('America/Guayaquil', statement_timestamp()), ${formatoInstante}) AS ahora,
        COALESCE((SELECT jsonb_agg(v ORDER BY v.desde) FROM (
            SELECT ${catalogo.clave} AS id, ${catalogo.principal}::text AS importe,
                ${catalogo.importes.map(campo => campo + '::text').join(', ')},
                ${catalogo.observacion ? 'observacion' : 'NULL::text AS observacion'},
                to_char(vigente_desde, ${formatoInstante}) AS desde,
                to_char(vigente_hasta, ${formatoInstante}) AS hasta
            FROM ${catalogo.tabla}
            WHERE reemplazada_en IS NULL ${catalogo.conEstado ? 'AND estado' : ''} ${condiciones.join(' ')}
        ) v), '[]'::jsonb) AS vigencias`, alcance);
    return fila;
}

async function comparar(client, catalogo, alcance, plan) {
    const { desde, hasta } = rangoAfectado(plan);
    if (catalogo.esModalidad) {
        const { rows } = await client.query(`WITH candidatos AS (
            SELECT v.id_viaje, v.fecha_inicio, ch.nombre AS chofer,
                COALESCE(v.instante_configuracion, instante_para_fecha(v.fecha_inicio)) AS instante,
                string_agg(DISTINCT m.modalidad::text, ', ' ORDER BY m.modalidad::text) AS guardado
            FROM detalle_viaje d
            JOIN viaje v USING (id_viaje)
            JOIN chofer ch USING (id_chofer)
            JOIN modalidad_tarifa_gasolinera m ON m.id_modalidad_tarifa = d.id_modalidad_tarifa
            WHERE d.id_gasolinera = $3
                AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
            GROUP BY v.id_viaje, ch.nombre
        ), comparacion AS (
            SELECT c.id_viaje, c.fecha_inicio::text AS fecha, c.chofer, c.guardado,
                COALESCE(p.modalidad, 'SIN_VIGENCIA') AS propuesto
            FROM candidatos c
            LEFT JOIN jsonb_to_recordset($4::jsonb) AS p(desde timestamp, hasta timestamp, modalidad text)
                ON tsrange(p.desde, p.hasta, '[)') @> c.instante
            WHERE tsrange($1::timestamp, $2::timestamp, '[)') @> c.instante
        )
        SELECT * FROM comparacion WHERE guardado IS DISTINCT FROM propuesto
        ORDER BY fecha, id_viaje`, [desde, hasta, alcance[0], JSON.stringify(plan.despues)]);
        return rows;
    }
    const esTarifa = catalogo.conEstado;
    const condiciones = catalogo.alcance.map((campo, i) => `AND t.${campo} = $${i + 4}`);
    const candidatos = esTarifa ? `
        SELECT d.id_detalle_viaje AS id, v.id_viaje, v.fecha_inicio, d.valor_transporte AS guardado,
            d.galones AS unidades, COALESCE(v.instante_configuracion, instante_para_fecha(v.fecha_inicio)) AS instante
        FROM detalle_viaje d JOIN viaje v USING (id_viaje)
        JOIN ${catalogo.tabla} t ON t.${catalogo.clave} = d.${catalogo.clave}
        WHERE (v.estado = 'REGISTRADO' OR v.conservar_costos) ${condiciones.join(' ')}
    ` : `
        SELECT v.id_viaje AS id, v.id_viaje, v.fecha_inicio, c.valor AS guardado,
            c.kilometros_aplicados AS unidades, COALESCE(v.instante_configuracion, instante_para_fecha(v.fecha_inicio)) AS instante
        FROM costo_viaje c JOIN viaje v USING (id_viaje)
        WHERE c.tipo_costo = 'COMBUSTIBLE' AND (v.estado = 'REGISTRADO' OR v.conservar_costos)
    `;
    const calculo = esTarifa ? 'round(c.unidades * p.valor_por_galon, 2)'
        : 'round(round(c.unidades * p.consumo_galones_km, 6) * p.precio_por_galon, 2)';
    const { rows } = await client.query(`WITH candidatos AS (${candidatos}),
        comparacion AS (
            SELECT c.id, c.id_viaje, c.fecha_inicio::text AS fecha,
                c.guardado, ${calculo} AS propuesto
            FROM candidatos c LEFT JOIN jsonb_to_recordset($3::jsonb)
                AS p(desde timestamp, hasta timestamp, ${catalogo.importes.map(c => c + ' numeric').join(', ')})
                ON tsrange(p.desde, p.hasta, '[)') @> c.instante
            WHERE c.fecha_inicio >= $1::timestamp::date
                AND ($2::timestamp IS NULL OR c.fecha_inicio <= $2::timestamp::date)
                AND tsrange($1::timestamp, $2::timestamp, '[)') @> c.instante
        )
        SELECT * FROM comparacion
        WHERE guardado IS DISTINCT FROM propuesto
        ORDER BY fecha, id_viaje, id`, [desde, hasta, JSON.stringify(plan.despues), ...alcance]);
    return rows;
}

async function guardar(client, catalogo, alcance, plan, usuario, motivo) {
    const { anterior, izquierda, propuesta } = plan;
    if (anterior) {
        await client.query(`UPDATE ${catalogo.tabla} SET reemplazada_en = clock_timestamp()
            WHERE ${catalogo.clave} = $1`, [anterior.id]);
    }
    async function insertar(fila) {
        const columnas = [...catalogo.alcance, 'vigente_desde', 'vigente_hasta', ...catalogo.importes];
        const valores = [...alcance, fila.desde, fila.hasta, ...catalogo.importes.map(campo => fila[campo])];
        if (catalogo.observacion) {
            columnas.push('observacion');
            valores.push(fila.observacion);
        }
        const { rows: [nueva] } = await client.query(
            `INSERT INTO ${catalogo.tabla} (${columnas.join(', ')})
                VALUES (${valores.map((_, i) => '$' + (i + 1)).join(', ')})
                RETURNING ${catalogo.clave} AS id`,
            valores
        );
        return nueva.id;
    }
    const idIzquierda = izquierda ? await insertar(izquierda) : null;
    const id = await insertar(propuesta);
    const resultado = { ...propuesta, id };
    await client.query(`INSERT INTO revision_vigencia_operativa(catalogo, id_usuario, motivo, detalle)
        VALUES ($1, $2, $3, $4)`, [
        catalogo.tabla, usuario, motivo,
        { alcance: Object.fromEntries(catalogo.alcance.map((campo, i) => [campo, alcance[i]])),
            operacion: plan.operacion, anterior, propuesta: resultado, idIzquierda }
    ]);
    return resultado;
}

function editor(catalogo) {
    return {
        async listar(id) {
            return historial(pool, catalogo, await obtenerAlcance(pool, catalogo, id));
        },
        async revisar(id, datos, usuario) {
            if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw createHttpError('Indica los datos de la vigencia.', 400);
            const valores = catalogo.valores(datos);
            const confirma = usuario != null;
            const motivo = confirma ? validateOptionalText(datos.motivo, 'Motivo', 500) : null;
            if (confirma && !motivo) throw createHttpError('Indica el motivo para guardar la vigencia.', 400);
            const client = await pool.connect();
            try {
                await client.query(confirma ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
                if (confirma) await lock(client);
                const alcance = await obtenerAlcance(client, catalogo, id);
                const { vigencias, ahora } = await historial(client, catalogo, alcance);
                const plan = planificarVigencia(vigencias, ahora, datos, valores);
                const impactos = await comparar(client, catalogo, alcance, plan);
                const version = createHash('sha256').update(JSON.stringify([catalogo.tabla, alcance, vigencias, plan, impactos])).digest('hex');
                if (confirma && datos.version !== version) {
                    throw createHttpError('Las vigencias o los viajes cambiaron. Revisa la nueva vista previa.', 409);
                }
                const resultado = confirma
                    ? await guardar(client, catalogo, alcance, plan, usuario, motivo)
                    : { antes: vigencias, ...plan, impactos, version };
                await client.query('COMMIT');
                return resultado;
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            } finally {
                client.release();
            }
        }
    };
}

module.exports = {
    combustible: editor(combustible), porTerminal: editor(porTerminal), porCapacidad: editor(porCapacidad),
    modalidad: editor(modalidad)
};
